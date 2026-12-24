# Known issues

## Content Studio (`/cms`)

The authenticated `/cms` editor manages the `RoomContent` of B03 GF, 01 and 02.
Draft and published overrides are atomically written to
`WAYFINDING_CONTENT_STORE`, or `.data/content-overrides/B03-<floor>.json` by default.
Draft saves do not affect visitors; publishing makes the override available to
the public app on its next request. The content store and uploaded assets use
local disk by default (`.data/content-overrides` and `.data/media`). Deployments
with ephemeral filesystems must mount persistent storage at
`WAYFINDING_CONTENT_STORE` and `WAYFINDING_MEDIA_STORE`; no cloud provider is
configured or implied. Uploads are admin-authenticated, same-origin, limited to
JPEG/PNG/WebP/AVIF/MP4/WebM, 20 MB for a picture and 60 MB for a video (the CMS compresses images to AVIF and
re-encodes videos in the browser first, D158; images are stored at the kiosk slot size, about 30 KB on average at SSIM >= 0.96; see D059 and its amendment), signature-checked, and stored under opaque
server-generated names. Canonical content, room geometry, navigation evidence
and source provenance are never rewritten. Optional content presentation fields
control block color and bilingual map stickers. Draft and published overrides
are validated when read and before public substitution. Writes use an exclusive
lock, unique temporary files, atomic rename, and a content revision to reject
stale editors.
Malformed overrides fail closed and the public app falls back to canonical
validated content.

**Photos with per-pixel noise or very fine texture cannot reach SSIM 0.96 within the cap.** They are stored at up to 72 KB (rescue cap), flagged in the upload status line ("below the quality floor"), and still ~40 % smaller than before. Cause: the SSIM floor is a fixed gate and the rescue cap bounds the size. Mitigation: re-shoot / use a less noisy source, or raise `IMAGE_SLOT.rescueCap`.

**The stored photo is 1152 px wide (portrait: 864x1152).** The 4K low-reach dock hero is 1344 px wide, so a photo is shown enlarged 1.17x there; the 1080p kiosk shows it at 0.58x (sharp). Raise `IMAGE_SLOT.width/height/longSide` (and the caps) if a 4K kiosk is deployed.

**Sign pictures need review by a Deaf reviewer (2026-12-13, CMS and content staff only; not shown on the kiosk).** The visitor option "Sign language" shows hand-shape pictures: letters of the Arabic sign alphabet (a Wikimedia Commons chart, CC BY-SA 4.0) and of the one-handed English manual alphabet (public domain), spelled out letter by letter. No licensed picture exists for the direction words (left, right, straight, back, lift, stairs, escalator, floor, destination, start, here, enter), so they are fingerspelled too, which is not how Deaf signers say them. Before the option is promoted, an Egyptian Deaf reviewer or interpreter must check the alphabet pictures and supply or approve word signs; a room `signLanguageVideo`, where present, stays the preferred option. Missing words and sources: `apps/web/public/sign/manifest.json` (`missingWords`), `apps/web/public/sign/ATTRIBUTION.md`, D028.

Raised-block correction (2026-10-12): previously missing enclosed-room blocks now have candidate source-derived display outlines on GF and 01, including lifts/escalators. Original semantic unknowns are retained where label position or closure interpretation prevents promoting a contour. Open circulation, the skylight void and schedule-only First Floor entries without source positions are intentionally not fabricated as solid blocks. GF G-19/G-20/G-21 routes now stop at the cafeteria suite entrance; internal suite access remains unmapped and is explained in both languages. See `SEMANTIC_REVIEW.md` for generation evidence.

## Visual route rounding limits (2026-10-18)

Safe visual rounding now includes ordinary branching corridor junctions on GF
and configured Floor 01. Door/approach landings and accessibility/restriction
transitions remain exact, so those corners can remain angular. Curves shrink or
fall back when supplied wall/enclosure evidence disallows them. The validator
checks rendered centerline chords, not the pixel-wide stroke's physical clearance;
no metre scale or accessibility evidence is inferred. See `docs/ROUTE_SMOOTHING.md`
and `artifacts/corner-rounding/` for parameters, diagnostics and matched captures.

## First Floor phase 1–2 limits

The complete source/semantic bundle is available as configured floor `01`; interactive GF↔01 selection and renderer refinements belong to phase 3. Building metadata and server imports are shared prerequisites for validating and previewing the bundle. The client still receives one configured floor.

- Five schedule entries (F-10, F-18, F-28, F-29, F-45) have no usable source plan marker. The review accounts for all 59 entries; the runtime directory correctly contains 54.
- F-17 has competing stair identities; F-49 lacks a mapped exterior walking surface; F-57 lacks a continuous supported corridor approach. These three endpoints remain null. F-30 now has a source-door landing connection. Other approaches are candidate drawing evidence; connectivity and physical access are separate.
- No First Floor kiosk/default start, metre scale, photographs, confirmed accessibility or cross-floor connections are supplied. Accessible-only therefore rejects the unknown links. Shared-suite changing-room approaches retain bilingual qualifications.
- Existing UI limitations carried to phase 3 include `Go here` retaining Browse mode (availability gating is done: D092). The source-texture letterboxing/alignment defect is fixed: CAD pixels now span the canonical viewBox, and selection no longer lifts footprints off the plan. No facility approval is implied by the phase 2 bundle.
- Browser sessions request an absent `favicon.ico` (404), inherited from GF. Model-driven tester-army exploration requires a provider key or saved e2e subscription login; this environment currently has neither. Deterministic e2e runs are reported separately.
- AXI Chrome captures after route selection show black unselected room roofs (`axi-route-en.png`, `axi-mobile-ar.png`); its default capture and Playwright route captures show the expected shading. This observed renderer issue needs phase 3/4 browser diagnosis; it does not establish a geometry or routing failure. No shading fix or cross-browser visual approval is claimed in phase 2.

## Fixed: start change auto-played a route; explicit start lost on floor switch (2026-12-15)

- Symptom 1: after a route played, picking another start immediately computed and played a route to the old destination (and opened the lift/escalator dialog for cross-floor). Cause: the route was derived from start and destination state with no explicit "go" gate. Fix: `routeArmed` state in `WayfindingApp`; start changes disarm and stop playback, the new "Go" button or Go here re-arms (D051).
- Symptom 2: a route from a 01 room (Start here, or the start select) to a GF room began at the kiosk / Main Entrance. Cause: `changeFloor` (FloorSwitch and Low reach map pane) cleared `customStartId`, and the visitor must switch floors between "Start here" on one floor and "Go here" on the other. Fix: the start is kept across floor changes (both directions). Tests: `tests/integration/start-point-state.test.tsx`.

## Fixed: Go here again on the same room left the route line hidden (2026-12-21)

- Symptom: after Go here on a room, pressing Go here on that same room again (normal or Low reach mode, from the room card or the keyboard room list) kept the Directions panel but hid the route line and left playback at `idle` until Play was pressed. Visitors described it as "the routes get deleted until I restart the app".
- Cause: `goToRoom` stops playback and sets the phase to `idle`; the effect that starts or completes a route only reruns when `routeKey` changes, and it does not for the same route. `staticReveal` is 0 for an idle phase at progress 0, so the drawn line stayed hidden.
- Fix: `goToRoom` bumps a `routeRequest` counter that is a dependency of that effect, so asking again for the same route restarts it exactly like the first Go here (plays, or completes at once under reduced motion). Test: `tests/integration/route-rerequest.test.tsx`.
- Unchanged by design: switching floors clears the destination, and the 90 s idle reset clears the route, the start and Low reach.
- Note: in Low reach, tapping the room that is already selected in the Rooms list keeps the Rooms section open; its card is on the Room tab.

## Current routing scope

Drawing-based navigation is enabled. The source-constrained graph contains 149 nodes and 148 edges and serves all 54 directory approach endpoints. Candidate provenance does not blanket-disable routes; wall/enclosure checks remain mandatory. A named Main Entrance planning origin supplies a usable default while the physical kiosk is unconfigured.

- **Three destinations have incomplete exterior connections:** G-06 Storage, G-17 Stair 4, and G-23 Stair 2. Their visible doors are outside the connected interior network, and the PDFs do not delineate the ground connections needed to reach them. The UI explicitly labels these journeys partial, rather than claiming arrival at another room's entrance. Exact missing source segments and layer evidence are in `EXTERIOR_ACCESS_REVIEW.md`.
- **Some destinations are qualified approaches:** Clinic via Reception, Storage via Services/Kitchen, open circulation landmarks and the skylight perimeter. Per-room bilingual notes explain the endpoint; arrival wording refers to the mapped entrance/approach. A connected approach is not a claim of surveyed exact room-door arrival.
- **Kiosk location is unconfirmed.** The physical kiosk node stays null. Clearing a custom start restores the configured kiosk when present, otherwise the clearly named Main Entrance planning origin; no false 'you are here' marker is introduced.
- **Scale is uncalibrated.** No travel distances may be stated in metres until a real dimension and its endpoints are verified.
- **39 room contours are candidates; 15 rooms use source-label markers.** The automatic stair G-32 contour was rejected after visual review found leakage into the adjoining elevator space. See `SEMANTIC_REVIEW.md` and `data/buildings/B03/GF.review.json` for individual evidence and review actions.
- **Schedule and plan disagree** on several codes/names (notably G-08, G-17, G-24, G-25, G-34). The full inventory preserves both sources and flags conflicts rather than treating a translation or alias as a resolution.
- **Physical accessibility and public access are unknown.** Directory visibility does not assert access. Accessible-only routing excludes unknown links.
- **Content is placeholder copy; no room photos were supplied.** Details use source-map thumbnails and explicit placeholder descriptions.
- **Graph validation has pre-existing failures.** The current published First Floor graph fails `npm run validate:data` and `npm run test:data` at `graph.edges[122]`, which crosses outside navigable areas. With the original branch graphs, validation reaches the Ground Floor and fails at `graph.edges[0]`, which leaves navigable areas. The edited First Floor graph and its related floor changes predate this transition implementation and remain intact for review.

## Architecture limits

The public app currently supports GF and Floor 01 selection and routes between them only through matching, administrator-paired escalator or elevator landings. Candidate landings require source evidence and review notes on both floors. The runtime combines their published graphs with floor-scoped wall and walkable-area checks. Floor 02 is not registered in the public app, and no transition should be considered field-verified until its physical identity, access, and status are confirmed.

Card speech highlight (word-by-word, tap-to-seek): real word positions come from the voice's `boundary` events, whose support varies by browser and voice (many network voices and some headless browsers send none). When no boundary arrives within about 600 ms of the start, `packages/audio` switches to a time estimate (about 14 characters per second, scaled by the visitor's speech rate), so the highlight can run ahead of or behind the real voice, and if the engine sends no events at all the estimate also decides when speech has ended. The estimate is an approximation, not a measurement; the Rewind and Continue buttons and tap-to-seek restart from character offsets, which a voice may honour only at word level.

Browser speech depends on installed voices and browser playback policy. Chrome lists 19 Google voices of its own and none is Arabic (Chromium `network_speech_synthesis` manifest, read 2026-12-22); on Windows every other voice comes from Windows. Install an Arabic one on each kiosk: see `DEPLOYMENT.md`. The adapter cannot guarantee an Arabic voice on every kiosk; provision and test the chosen kiosk browser or substitute deterministic audio through TTSService.

## QA status

The initial wall-crossing, enclosure-escape and floor-consistency findings are fixed. R2 independently checked all 148 graph edges against the wall evidence and full enclosure union, preserved source hashes/coordinate checks, and passed 1,296 assertions. Positive room-to-room browser journeys and full route-matrix tests replace the previous unavailable-only acceptance tests. Final run details are maintained in `QA_REPORT.md`.

Visual volume height is an illustrative wayfinding convention, not a measured ceiling/wall height. Physical access restrictions and wheelchair suitability remain unknown even when a source drawing route can be calculated.

Open test failure (found 2026-12-14, present since at least commit 00e70af): `tests/integration/map-blocks.test.ts` expects the G-19, G-20 and G-21 door nodes to share the Cafeteria (G-18) entrance point, but the stored points differ by about 5 map units (G-18 [2641.99, 1618.06], G-19 [2640.74, 1623.05], G-20 [2640.06, 1627.06]). Either the test or the door nodes need a decision; the route data was not changed. `tests/integration/route-worker.test.ts` intermittently exits with "Worker exited unexpectedly" on a loaded machine (passed 5/5 when run alone).
# Navigation Graph Editor (2026-11-02)

`/admin` now has an authenticated, source-backed GF corridor editor. Configure
`WAYFINDING_ADMIN_USER` and `WAYFINDING_ADMIN_PASSWORD` (5+ characters) in the
deployment secret store before use. Access fails closed until the server
restarts with both values. See [editor operations](navigation-editor-admin.md).

Local development is configured with the ignored `apps/web/.env.local` pair
`admin`/`admin`; this five-character password is intentionally unsuitable for
shared or production environments.

Source spine controls and reviewed V2 connections edit the source candidate.
Graph nodes can be moved or deleted in a separate admin simulation; connected
edge endpoints update with node moves, and deleted nodes remove incident
simulation edges. These node edits are stored only in preview drafts and do not
change source configuration or normal wayfinding. `Run in admin` skips geometry
validation for route simulation; `Build source candidate` retains the existing
geometry and connectivity gates. Undo/redo, group translation, numeric editing,
snap, box/lasso selection and draft export/restore are available.
Rotation/scaling and independent wall offsets are not implemented because the
source schema/evidence does not define safe semantics for them.

No verified building envelope is present in the current floor contract. The
editor reports structural wall and walkable-domain boundary distances, but
building/facade clearance is explicitly unavailable. It does not infer
building edges from the SVG viewBox.

Baseline reproduction from the current V2 source config produces 174 nodes,
155 edges, 25 components and 52 edged room approaches. This differs from the
edited, uncommitted diagnostic artifact in this worktree; the editor regenerates
from authoritative config, not that generated artifact. Geometry tests pass;
full acceptance remains FAIL because the source graph is disconnected and
contains a pre-existing duplicate undirected edge pair. G-39/G-40 stay
edge-free; G-35/G-01 and G-37/G-42 pair connectivity is retained. Confirmed
admin saves replace `data/buildings/B03/GF.graph.json`, used by the runtime app.
Geometry/connectivity findings remain diagnostics and do not block saving.

## CMS presentation previews and color categories (2026-11-10)

The CMS uses actual semantic/display footprints and canonical source texture UVs for the compact room preview. Rooms without a supplied footprint show drawing detail and the draft color/sticker swatch only; no replacement contour is inferred. WebGL failure also uses the labeled drawing fallback. Extrusion height remains illustrative. Preview navigation/audio controls are intentionally inactive. Named color categories and their assignments publish together and do not change semantic room categories or access evidence.

The required data checks in this shared worktree remain blocked by the existing `graph.edges[5]: edge crosses outside navigable areas` failure. The CMS upgrades do not repair or regenerate that graph. Independent browser verification of the sticky/stacked preview and published presentation remains a separate check.

## B03 Floor 02 connections

Floor 02 has public drawing routes and an editable Workshop graph. Its shared
lift lobby point has separate direct pairs to GF and 01 based on user review.
Individual car identity and lift accessibility remain unknown.

Without the two experimental Floor 01 strips, the lift connector to
`B03-01-j143585` is fully covered by the existing walkable union. The
connector to `B03-01-F-19-approach` loses 17.02 drawing units of coverage.
Both clear the supplied walls and candidate room footprints. The uncovered
length still needs source evidence of walkable floor. Routes to or from Floor 02
omit that connector.

## Listing rules (D061)

- Hidden rooms are matched by their English name (`HIDE_RULES` in `apps/web/lib/listing-visibility.ts`). A renamed room (for example a CMS-independent data change of "Storage" to "Depot") is listed again until a rule is added; there is no per-room flag in the data.
- "Service", "Service Room", "Services" and "HVAC Cabinet" stay listed (not in the confirmed list). Say so if any of them should be hidden. "Kitchen" (G-20) and "KITCHENETTE" (S-25) are hidden since the 2026-12-21 amendment (lists now GF 30, 01 31, 02 13; Navigate selects 75 options).
- The CMS Low reach curation editor still lists hidden rooms; an "include" override on one has no effect because the stepper only walks listed rooms.
- The e2e specs (`tests/e2e`, not part of `vitest run`) reach hidden rooms by tapping their block (`helpers/tap-room.ts`, needs the dev-only `window.__roofNames` hook); they were edited but not run in this session.

## Room photographs (D062)

- 25 rooms have real photos; every other room still shows the source-drawing crop (`image: null`). Folder pictures that were not used: facade (no room), IT-room door, G-50 / G-46 / G-45 doors.
- Low-confidence Drive-folder to room mappings that the user approved: G-30 Meeting Room (three meeting rooms exist: G-30, F-53, S-13; the photo cannot show the floor), F-35 VR & XR Lab (folder "معمل الواقع الافتراضى والممتد 2"), F-54 Visual training. G-16 Audio Visual is medium confidence (the folder is named for the stage control room, which also matches G-44). Confirm with academy staff.
- F-36, F-51 and F-54 pictures are single-device close-ups, not room views.

## Taps that close an overlay on press (D063)

- `TransitionChoiceDialog`'s backdrop closes on `onMouseDown` (tap outside the dialog = cancel). The rest of that tap (click) can reach the map under the finger and select the block there; the floor-change notice had the same flaw and is fixed (D063). The dialog's cancel also clears the destination, so the visible effect is a stray card, not a wrong route. Not changed here (out of scope of the report); the same "stay the target until the click" rule would fix it.
- Other overlays that remove themselves on pointer-down were not audited beyond these two.

## Mall features (spec 004, 2026-12-22)

What is built is described in `docs/mall/`. This list is what is missing, unproven or waiting on a decision.

### Not built yet
- Release work: hosting guide, backup and restore, real points at NAID, accessibility pass, two-week run (T701 to T705).

### Not proven on real hardware
- The 8-hour ad loop on the real kiosk has not run. Covered instead: 8 simulated hours hold at most three files and release every other one, and short real loops in Chrome.
- No real kiosk, touch screen, phone, weak CPU or screen reader was used. Chrome ran with software rendering. Safari was not available, so `Range` is tested by request only.
- Size, direction and computer of the NAID screen are unknown (spec section 15). If it is larger than Full HD, revisit D082.
- `tests/e2e/idle-ads.qa.spec.ts` publishes, so it needs its own server with throw-away stores (see its header).

### Seen while testing the merged features
- **Fixed (D154): "You have arrived at your destination." showed too early.** Steps were announced by their reading time ahead of the arrow. The arrival now shows only at the end.
- An accessibility scan (axe, in `wayfinding.qa`) reports two serious findings: the map's `div` has an `aria-label` without a role, and "Verified accessible routes only" has a contrast of 4.07 where 4.5 is needed. For T704.

### Setup and behaviour to know
- A screen opened by IP address or host name needs `?screen=<id>`, or it never resets by itself (D065).
- "Last seen" of screens is kept in memory, so it starts again after a server restart.
- A screen gets published changes within 5 minutes, not at once.
- During a flood of wrong sign-ins, staff are answered 429 too until it stops (D066).

### Data and decisions still open
- No real ATM, exit or screen positions are placed.
- The data has no ATM and one exit (Main Entrance) on any floor.
- **G-28 Clinic is not a destination now**, because `availability.json` marks it unavailable. If it is open, remove its entry there and regenerate, or give it a shop record in the CMS.
- Should a screen return to Arabic or English after a reset? It is English today (Venue settings).
- Domain and hosting for NAID, needed before any code is printed.
- May visitors use Lifts 1 to 3 (GF to 01)? The app does not use them.

### Shops (D090 to D092)
- Notes and descriptions of **other** blocks can still name a former neighbour (for example "through Reception"): they are free text of the drawing data. Edit the text in the CMS room editor, or the drawing data.
- A facility tag (`roomTags`) stays on a block when a shop is put on it, by design (D064). So if a shop takes the place of a toilet or prayer room, the quick button still leads there until staff set "Quick button leads here" to None in the Shops tab.

### Logos on the blocks (D130)
- **Frame time on the real kiosk is not measured.** With software rendering the logos add one draw call and no clear change (docs/mall/roof-logos.md). If the kiosk is slower with them, switch blocks off in the Shops tab.
- On a phone that shows the whole floor many blocks are too small: they show the name, or nothing as before, until the visitor zooms in.
- A small block can show its logo without its name until zoomed. The name is still in the card, the lists and speech.
- High contrast and forced colours hide all names (as before), so there a logo stands without a name.
- Colour-vision and monochrome settings do not change the colours of logos.
- The outline is decided by counting pixels: a logo whose smaller part has the colour of the roof (under a quarter of it) can lose that part. Upload a version with its own background then.
- A very wide logo is small, because its place is a square. A square version of the brand's mark reads better.
- **A white logo is readable but faint in the lists** (36 to 44 px, white on white with a thin contour, D152). A version with its own background reads better.
- While a block is hovered with a mouse its logo is not checked against the hover colour. Touch screens have no hover.
- A logo that could not load is tried again after 5 minutes, then less often, up to an hour. A reload tries at once.

### Logo size and card voice (D150, D151)
- **Logos uploaded before D150 keep their old size** (up to 20 KB). Upload them again to shrink them.
- The 5 KB limit is applied in the browser, not by the server. A browser that cannot decode or re-encode the picture uploads the original, and the line under the upload says that it is over the limit.
- SVG files are not accepted: export a PNG of about 1000 px or more first.
- **Continue can be a few words off with a voice that does not report its words.** The place is then an estimate (see "Card speech highlight" above). Real voices, Arabic ones included, were not tested: the browser tests use a stand-in voice.


### Round logo on the card (D152)
- The circle is empty until the logo file has arrived. On a slow network that can be seen for a moment.
- A logo with its own square background shows as a square inside the circle. A transparent file, or a round one, looks better.
- Letter shapes differ between devices, because the app uses the device's own font (D017). A device without a bold Arabic font shows Arabic names thin. Windows has one.

### Card, gallery and videos (D157 to D159)
- **Uploading a long video takes a while**, because the editor's own computer does the work. A clip over the limit is stored at 720p, and one that is still too long is refused with the reason.
- A browser without video encoding (WebCodecs) uploads the original, which must then be under 60 MB. Sound that is already AAC is copied; a browser that cannot encode AAC stores other sound as Opus, which some iPhones may play silently (the CMS says so).
- Automatic playback was not tried in Safari.
- The card can grow by about 32 px when the voice opens More.
- **Seen, cause not found:** at 3840x2160 in English the card closed by itself just after Listen, in 2 of 3 automated runs on a slow machine without a graphics card. Not seen in 6 further runs of the same steps (2 of them slowed down 3 and 6 times), nor at 1920x1080. Steps: demo screen, open G-24, More twice, swipe three times, open and close the large picture, Listen. Watch for it on a real 4K kiosk.

### Main screen (D162)
- With enlarged text on a small screen fewer places are visible at once: one full row at 1366x768 and 640x900. The list scrolls.
- When the destination is off screen after the walk (for example G-06), its card stands at the screen's edge and can cover the end of the route. At 1366x768 in English it also covers part of the zoom buttons. Closing the card clears it.
- In Follow view the small growing card can pass over the quick places for a moment.
- In the development server only, the walk bar can stay at 0%: React's strict mode mounts it twice. The production build is right.
- No category has sub-categories yet, so the second row is tested but not seen in use.
- Old browser tests: 8 of `wayfinding.qa` fail, all of them also without the route card (D164). `floor-01.qa` expects a screen without a preset starting point and also failed before.

### Content studio (D160)
- Pictures and videos are put in order with the Earlier and Later buttons. Drag and drop comes with the redesign.
- The sign-language video of a room is not shown on a shop placed on it. Shops get their own field with the redesign.

### Temporary closures (D094 to D096)
- **A closed stretch on GF can cut floor 02 off from some starts even when another corridor is free.** Routes to floor 02 use the strict wall check, and some GF and 01 paths drawn in `/admin` do not pass it. The CMS lists the places before you close. To fix: redraw those paths in `/admin` clear of the walls.
- A path closes as a whole, from junction to junction, also where the area only touches one end. A door on that path is closed with it.
- **`npm run pipeline` writes the old shared landing of floor 02 again.** Run `split_vertical_landings.py` after it (docs/mall/closures.md).
- A floor published in `/admin` before this keeps its shared landing: its two lifts close together, as "Lift 5", until it is published again. Its escalator is used both ways, so a visitor going up can be led to Escalator 1, which runs down. The steps then say "Take the escalator" without a direction. Publish such a floor again in `/admin`.
- A phone code scanned from a screen that ran the older version names one lift. The phone then asks "lift or escalator" again.
- Left and right are said only for two lifts side by side. Three or more in a row are called by name, so they need a sign on the wall.
- Not checked: a real screen, a real phone, a screen reader, spoken Arabic. The one-minute check was measured on a cloud machine only.

### Offers (D110 to D112)
- A phone that stays open does not hear of a newly published offer until it is reloaded. Its days still start and end by themselves.
- If an offer ends at midnight while someone is reading the tab, the panel goes back to Navigate without a word.
- A screen without a network goes on counting from its own clock and the last answer of the server. Changing the device's clock in that time moves the day with it, until the next answer.
- Opening an offer is not counted in the reports; the route it starts is (later idea, spec section 16).
- Not checked: a real screen, a real phone, a screen reader.

### Floor of the map (D140)
- **The garden on GF is invented**: the drawings show no grass, trees or paving. Remove it if the site looks different (docs/mall/map-ground.md).
- 01, the void over the GF skylight (confirmed open by Sara, 2026-12-22) has an edge but no railing model like the east void.
- 01, Stairs 4: the block covers only the stair well, so the steps around it have the tone of a closed area.
- `*.ground.json` belongs to one version of the drawing. After a new `master.svg`, or if `/admin` adds a corridor outside today's outline, run `ground_surfaces.py`. The unit test notices a new drawing, not a corridor published in `/admin`.
- Without WebGL the flat map still shows the drawing.
- Not checked: a real screen, a real phone, a graphics card.

### Quick buttons and demo places (D093)
- **No real ATM, second exit or screen position exists yet.** Until staff place them the ATM button is hidden and Exit leads to the Main Entrance only.
- A screen with no position starts at the Main Entrance, which is also the only exit: Exit then draws a route of no length that says you have arrived.
- **The demo positions are invented** (`npm run demo:seed`). Never leave them on a real screen: run `npm run demo:remove`.
- **`demo:remove` also throws away every CMS change saved while the demo was on**, real ones included: it puts back the venue file from before the first seed. Do not seed a venue that is being edited.
- The demo pictures stay in the media folder after `demo:remove`. Nothing shows them.
- "Exit" is a way out for visitors, not an evacuation route (P6).
- Phones: the buttons are on the first sheet, so they are not there while a route is open.

- A quick button pressed in the first seconds after opening waits for floor data and shows nothing meanwhile: about 2.5 s on a simulated 3G line (1.6 Mbit/s, 300 ms). It also waits for the other floors that have a candidate, although one on the same floor wins. Later presses answer at once.
- Nearest was checked by walk length against every candidate by test, not by hand on the printed plan from ten starts per floor (the acceptance line of feature 5).
- Not proven on the real kiosk, a real phone or touch screen, or with a screen reader; the spoken question was not heard.
- Block types are set in the Shops tab only; floor 02 blocks are tagged there too.

### Tests that fail without these features
- 30 Vitest cases and 2 files that cannot load failed before this work; the list is in `specs/004-mall-kiosk-features/baseline.md`. Some other tests pass the 5 s limit only on a faster machine.
- The older browser suites `wayfinding.qa`, `floor-01.qa` and `floor-picker.qa` failed before this work and need rewriting. `wayfinding.qa` was partly updated with the shops: 12 of its 15 tests still fail, most on old expectations (a button inside the closed directory panel, labels without the floor name, no Linux reference pictures). The same 12 failed with the same errors before and after merging the shops with the ads.

- `tests/e2e/low-reach.spec.ts` needs a development server (`__playback` and `__pad` exist only there) and Chrome with a screen (`xvfb-run` on a headless machine).
- `navigation-authoring` (2 cases) fails, as it did before this work. `content-store` can run into the 5 s limit on a busy machine.

### Phones and QR codes (D100 to D102)

- **Do not print real codes yet.** There is no domain, and T311 (the chosen hosting proven on real phones) is open. A code printed with a trial address dies with that address.
- **Not tested on a real phone.** No Android or iPhone camera, no Safari, no real mobile network. The acceptance test of feature 3 is therefore open. Covered: Chrome at phone sizes, and codes decoded from screenshots.
- **Two speed targets are missed** on the slow test profile: map ready 5.4 to 6.6 s (target 5), second visit 2.5 to 3.9 s (target 2). The time is mostly the 3D code and starting it, which the page already had. Numbers: `docs/mall/phone-qr.md`.
- **No code on a screen that starts from a confirmed kiosk record** without a point: the address needs a start that is a place. Put a point with that screen's id on the map.
- A page left open on a phone does not hear of a later publish until it is reloaded.
- A phone's browser may drop a page in the background. `/r` then opens at step 1 again, not at the last step.
- A route to a place that can no longer be chosen (a shop now "coming soon", a point removed) opens the map with a notice, not the nearest match.
- The flat map (no WebGL) cannot be dragged; it moves with the steps and the + and - buttons.
- A route handed to a phone counts once on the screen (`route-start`) and once as `handoff`, not as a second `route-start`.

### Usage reports (D120 to D122)

- The endpoint is public: someone can send false counts within the limits. Do not bill from these numbers.
- A crash or power cut can lose up to a minute. Whether the Windows kiosk writes on closing its window was not tested.
- One server process is assumed. Two servers on one folder would overwrite each other's counts.
- Month files are kept for ever; nothing deletes old ones.
- A point deleted from the venue shows in reports by its id, not its name.

## Route card (D164)
- With reduced motion a route is complete at once, so the card opens on "You have arrived". The other steps are under All steps and on the progress line.
- The card stays at or under 45% of the screen height for a route on one floor. With the largest text some go over it: a one-floor route 46% (1366x768, English), a partial route up to 65% (1366x768), a lift route to another floor up to 59% (1366x768). On narrow screens the card's text stops growing at a share of the screen's width.
- With the largest text, the room card of the destination often does not fit above the route card (1366x768, 640x900, and long routes on larger screens): only the label shows. In the worst cases not even the label fits.
- On arrival Low reach still shows "Go there" on the destination's card (seen in the browser). The phone's route sheet shows no destination card, so it has no such button.
- A floor button pressed in Whole map ends the route, as a floor change did before.
- Not checked on a touch screen or with a screen reader.

## Directions (D154)
- The 01 graph still holds fragments of 0.2 to 1 unit where edges meet. The step list ignores them; the source instructions in `packages/routing` still count them as turns, so do not show those directly.
- Before the 01 lift near (2487, 1311) one left turn of 82 degrees is not announced: the walk goes 74 units to the side and then turns right into the lift, just inside the sideways-step limit. "Take the lift" is the next thing said. It is the one listed exception in `route-steps-geometry.test.ts`.
- When a cue is still being spoken as the arrow stops, "You have arrived" is spoken after it, up to 2.5 s later (in about 35 to 40% of routes with voice; median under 1 s). The text is on time.
- Speech lengths are estimates; timing with a real voice on the kiosk has not been checked.
- A speech engine that never reports that it started gets no hold, so a cue can still be cut there (D156). Not seen; the check used a stand-in voice.
- The reason for missing speech is written only in the Accessibility panel. On the card the buttons are off and the reason is a tooltip and screen reader text, which a touch screen does not show.
- With the floor sentence, the floor notice lasts about 7 to 10 s with a slow voice instead of 4 s. A tap skips it.

## Categories (D163)
- Once a list is published, a new shop or point joins no category by itself, and changing a shop's Category field in Shops no longer moves it in the lists. The Categories tab shows how many places are in none.
- A release from before D163 reads a venue file with published or drafted categories as damaged (shops, offers, ads and closures off). Before going back to one, remove `categories` from `draft` and `published` in the file.
- Dragging does not scroll the page: to move an item past the edge of the screen, drop it, scroll and drag again, or use the arrow keys.
- A name is found from its start only: "kites" does not find a group named "Box kites".
- Low reach still shows the tree as one select; its own design is a later part.


## Low reach (D167)

- `tests/e2e/low-reach.spec.ts` passes (9 of 9) on a development server with throwaway stores, with software rendering; not run on a real GPU.
- Not checked: high contrast, a keyboard-only walk, a phone hand-off from the way view, a screen reader, a real kiosk, 4K, or a place with a logo or sign language video. Largest text was seen on an upright screen in Arabic only.
- On a wide screen the way view leaves an empty band between the card and the bottom row.
- The Arabic wording of the new labels has not been checked by an Arabic reader.

## Accessibility panel (D165)

- The Arabic wording of the panel and of the two lift sentences has not been checked by an Arabic reader.
- In the dark and yellow modes the page's colour filter also covers the panel, so the small before/after pictures on the cards show filtered colours.
- With the wheelchair card on, a route to another floor relies on a mapped lift link; nothing verifies that the way to it is step-free.
- Not checked on a real touch kiosk, with a screen reader or a Braille display, or with a real closure published from the CMS.

## Floor-change notice (D049)

- During the "Going to First Floor" notice the first tap on Pause/Continue may only close the notice. Not reproduced on the big screen at 1920×1080 (2026-12-23): Continue continued and the notice closed. Not checked on the phone page, in Low reach or in portrait.

## Staff pages redesign, part 1 (D166)
- Offers, Ads, Closures: date fields show the browser's own format; upload status and server problem messages can be in English on the Arabic page; the floor drawing's zoom labels are bilingual; the `idle-ads` and `offers` browser tests were not run after the redesign.
- A release from before D166 does not know `places[].signLanguageVideo`. Before going back to one, remove it from `draft` and `published` in the venue file.
- A shop's sign-language video has no web link and no caption tracks.
- Dragging a tile does not scroll the page: use the arrow keys for a place off the screen.
- Categories have no icons (drawn in cms4-06, no field or visitor design for them yet).
- On a 1366 px screen the Points drawing is small (about 390 px wide): use the zoom buttons.
- QR codes are downloaded or printed as before (SVG, A4, A6), not by one "Download to print" button as drawn.
- The room block preview shows the block alone, without its surroundings as in the drawing.
- Map colours preview is a flat plan of the floor's public rooms, not the visitor's 3D map; the chosen-rooms list has no pictures.
- The Settings page has no floor choice: to change floor, open a page that has one.
- `CmsEditor.tsx` still has a header Save and Publish for room content that no page shows.

## CMS Home and Reports (D166, open)

- Home: a "rooms need text" line for another floor opens that floor's Rooms page, not one room (a floor change reloads the studio). Points, categories and settings open at page level.
- Home: a change to kiosk settings made and saved on the Kiosk page shows the next time Home is opened.
- Home counts every room record without text, corridors included, as the Rooms page does.

## CMS preview (D169, open)

- The preview shows every saved draft, but "Publish this page" does what the page's own Publish does: drafts of other pages stay unpublished.
- It opens on the floor of the studio, not on the floor or item chosen inside a page: find the place in the preview.
- The "take it on your phone" code inside the preview leads to the published `/r` page.
- Pictures and videos are served by the public `/api/media/<name>` address, as before: a draft upload is readable by anyone who has its name.

## Phone place card (fixed, 23 December 2026)

- Since the Low reach redesign the place card on phones shrank to its picture: the text, "Go there" and the lift or escalator question were cut off and could not be pressed. The strip gave the card its height; the phone page now gives its own (`phone.css`). Checked at 390x844 in English and Arabic, at 320x640 and with 150% text. Component tests do not measure layout, so a change to the card's size in `low-reach.css` needs a look on a phone size too.

## Map paths editor (D170, open)

- Fixed with D170: checking Ground Floor paths ("Run in admin"; publishing was not affected) stopped with "None", because G-02 (Corridor 1) lost its point in an earlier publication and `reconstruct_centerline_graph.py` expected one for every room. Such rooms are now listed as `roomsWithoutApproach`. `opt/optimisation01` still has the old check.
- `tests/qa/*_test.py`: `floor_01_admin_editor_test` (3) and `floor_01_simplify_protected_test` (1) fail, as before D170. They write `data/buildings/B03/01.graph.json`: run them one at a time and restore it.
- Publishing from the editor also rewrites `data/buildings/B03/<floor>.graph.json` in the project folder, as before.
- The browser specs `admin-editor.qa`, `floor-01-admin-editor.qa` and `floor-02.qa` follow the new names and pass. The last `floor-02` case (publish) needs its own server with the sign-in in the spec, throwaway stores and `QA_FLOOR_02_ISOLATED=1`. The `floor-01` check takes about two minutes. Publishing rewrites files under `data/`: restore them after a run.
- The preview shows the unpublished paths of the floor being edited; paths saved for later on another floor are not in it.
- Room, point and line identifiers, server error texts, history entries from older drafts and the JSON reports are shown as they are, in English.
- A status message keeps the language it was written in until the next message.
- History entries (Expert tools) are the only record of each step; Undo and Redo have no names on their buttons.
- `tests/integration/admin-floor-view.test.tsx` still fails on names that did not exist before D170 ("Build source candidate", "Save isolated draft only").

## Phone search (D171)

- Not checked on a real phone or with a screen reader; enlarged text was tried by setting the page's text factor to 2 in the browser.
- On a phone, "Go there" to another floor leaves the lift or stairs choice clipped out of the card, so it cannot be seen (seen 2026-12-23, also before D171).

## Turning the map (D173)

- Only the "Turn the map" button refits the whole view. After a two-finger twist, a right-button drag or Low reach's turn buttons, part of the building can be off screen until the button is pressed, or the map is zoomed out or reset.
- A route is not reframed when the map is turned while it shows (one framed after turning uses the turned direction).
- Roof text is laid out for the default direction: turned about 90 degrees it reads sideways.

## Narrow kiosk header

- Prayer room has one type only, so there is no men's and women's pair for it (D174).
- With the largest text on a 360x640 screen the page is a few pixels taller than the screen, and Listen, Start from there and the lift or escalator choices are reached by scrolling the place card (D176).

## Found while making the baseline (2026-12-24, `80a9abf`, not changed)

- Most places on floor 01 have no route to or from floor 02: 154 of 1,350 ordered pairs from 01 to 02. A journey that touches floor 02 applies the strict wall check to the other floor too (`unsafeGeometryFor` in `apps/web/lib/journey.ts`), which drops hand-edited paths of floor 01 that the other journeys use. With the check off for those journeys, 1,122 pairs have a route.
- 5,922 of 16,502 drawn routes leave the walkable area somewhere (floors GF and 01), and 294 cross or touch a wall.
- `tests/integration/route-endpoint-pin-idle.test.tsx` passes, but an uncaught error (`model.built.turn is not a function`, `RoofNames.tsx`) is reported beside it.
- Running the tests rewrites the committed file `artifacts/qa/r2-all-pairs.json`.

## Client drawings (D179, 2026-12-24)

- **The git history and the older branches still hold the B03 drawings**, and the repository was public when this was written. Nothing was rewritten; what to do is the product owner's choice (plan D5).
- `apps/web/public/maps/B03/<floor>/master.svg` is served to anyone and carries CAD layer names. Plan task U101 (Q11) limits what visitors receive.
- `npm run check:drawings` cannot recognise a new screenshot or crop of a drawing.
- With the drawings present, these source checks stop at the same points as before D179, because the map data and content were edited after they were written: `tests/qa/source_truth.py`, `floor_01_source_truth.py`, `display_footprints.py` and three tests of `floor_01_admin_editor_test.py`.
