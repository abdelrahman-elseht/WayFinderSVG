# Temporary closures

Phase 6 of [the spec](../../specs/004-mall-kiosk-features/spec-plan.md) (feature 7, section 11, T801 to T811). Decisions D094 to D096. Open points: [KNOWN_ISSUES](../KNOWN_ISSUES.md) "Temporary closures".

## What staff do

CMS, **Closures** tab. No Publish: closing, a new day and Reopen take effect at once, and nobody's unpublished edit goes out with them.

1. Choose a lift, an escalator, or part of a corridor. For a corridor, press the drawing to mark the corners; the paths that would close turn red.
2. Check the reason (ready: "Maintenance / صيانة") and choose the expected last day.
3. Read what visitors could not reach any more, from each screen and QR sticker. A red box means every route from one of them would fail.
4. Close now. Reopen when the work is done: **nothing reopens by itself**. After the expected day every CMS tab shows a reminder.

An area that touches no path is refused: it would look closed and change nothing. A whole path closes where the area touches it, from one junction to the next.

## What visitors see

| Situation | What happens |
| --- | --- |
| Another way exists | The route takes it, with "Another way, because of maintenance", or "The left lift is closed, use the right one" |
| One lift is closed | The other is used, from entry to exit |
| The escalator going their way is closed | Shown, disabled, with the reason. The lift is offered, never the opposite escalator |
| No way at all | "Not available now because of maintenance" and up to three similar places they can reach. The place stays on the map and in lists |
| Never had a route | The old message. Maintenance is not blamed |
| The closure lands on a route already on screen | A message, then the new route or the similar places when they ask. The route never changes by itself |
| On the map | A no-entry sign on the closed lift or escalator, stripes on a closed area |

The same on a phone, in Low reach, by keyboard and in both languages. Quick buttons use the same closed paths.

A page in use hears of a closure within a minute. It also asks on the first touch after a pause, when a route starts, and when a phone comes back to the page.

## What counts as similar

Decided in `similarCandidates()` (`lib/similar-places.ts`, D067), then the start's floor first and the shortest walk.

- The same facility type when the place has one: a men's toilet for a men's toilet, an ATM for an ATM.
- Otherwise the same category, among places that lists show and that are open.
- "Other" is not a kind, so nothing in it is similar to anything. The same goes for toilets and changing rooms without a type: the category does not say men or women.
- Drawing rooms in "service", "office" and "circulation" are staff rooms, private offices and corridors: never offered. A shop that staff set up there is.
- Fewer than three is fine. None means the message alone, and the card's button stays "Go here", not "Similar places".

So give a shop a real category in the CMS: one left in "other" gets no suggestions.

## Lifts and escalators

| Name | Facing the doors / direction | Floors | Transition id |
| --- | --- | --- | --- |
| Lift 4 | left | GF, 01, 02 | `B03-transition-lift-4` |
| Lift 5 | right | GF, 01, 02 | `B03-transition-lift-5` |
| Escalator 1 | down | GF, 01 | `B03-transition-escalator-west` |
| Escalator 2 | up | GF, 01 | `B03-transition-escalator-east` |

Each has its own landing on every floor it serves, in place of one shared landing. A new escalator needs a direction in `/admin`.

**After regenerating the floors** (`npm run pipeline`, which still writes the old shared landing of 02) run `.venv/bin/python scripts/semantic-map/split_vertical_landings.py`. With `--check` it only says whether anything is missing.

Maps published before this keep working: a floor with the old shared landing routes as one lift (Lift 5), and an escalator without a direction runs both ways, until `/admin` publishes that floor again.

## How it was built

| File | Role |
| --- | --- |
| `scripts/semantic-map/split_vertical_landings.py` | One landing per lift and escalator, from the source drawings, with their evidence |
| `packages/routing/src/apply-closures.ts` | Which edges a closure shuts, and the graph with them closed. The router already refuses closed edges |
| `apps/web/lib/multi-floor-navigation.ts` | Joins floors: one link per lift and floor pair, one-way links for escalators |
| `apps/web/lib/journey.ts` | The graphs of one journey with its closures. Everything that routes asks here: page, worker, quick buttons, CMS |
| `apps/web/lib/closure-status.ts`, `similar-places.ts`, `landing-names.ts` | Is a closure the cause; what to offer instead; "left", "right", "up" |
| `apps/web/components/closures/` | Visitor messages. `map-render/ClosureMarks.tsx`: the signs on the map |
| `apps/web/components/venue/VenueProvider.tsx`, `lib/venue-updates.ts` | The quick check, and closures taken at once |
| `apps/web/lib/venue-closures.ts`, `app/api/admin/venue/closures/` | Close, change, reopen on the server |
| `apps/web/lib/closure-targets.ts`, `closure-impact.ts` | What can be closed; what it would cut off |
| `apps/web/components/admin/venue/tabs/ClosuresTab.tsx`, `../closures/` | The tab, the drawing, the reminder |

Caches need no revision (T803): a closure gives another graph object, and every kept route belongs to its graph object. Reopening gives back the original object, so the old route comes back exactly.

## Cost of the one-minute check

| | Measured |
| --- | --- |
| Unchanged answer (304, empty) | median 1.7 ms, 95% under 3.4 ms, request and answer on one machine |
| Full answer with the demo data | 4.9 KB, median 1.9 ms |
| 50 pages at once | 970 answers a second, so one server covers far more pages than a mall has |
| Page's own script time, 4x slower processor | too small to measure |

Cloud machine, 2026-12-22. Not a real phone and not a real network.

## Try it

`npm run demo:seed`, open `/cms?tab=closures`, close a lift, then ask for a place on floor 02 on `/?screen=demo`. Reopen, then `npm run demo:remove`.

## Tests

- `tests/unit/apply-closures.test.ts`: areas, split edges, reopening. `tests/unit/venue-closures.test.ts`: the API, days, an unpublished edit next to it.
- `tests/integration/split-landings.test.ts`: same rooms reachable as before the split, old and mixed maps.
- `tests/integration/closures.test.ts`: the published maps. Each lift on each pair of floors, both lifts, each escalator, rooms on GF and 01 around closed areas, similar places, a made-up mall with three escalators far apart.
- `tests/unit/similar-places.test.ts`: what may be offered, for every place in the building.
- `tests/integration/closures-visitor.test.tsx`, `cms-closures-tab.test.tsx`, `venue-updates.test.tsx`: visitor messages, the tab, the timing.
