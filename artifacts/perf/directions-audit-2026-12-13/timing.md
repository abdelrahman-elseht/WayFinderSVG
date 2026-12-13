# Timing: when the arrow reaches each instruction, and a proposed cue mapping

Source: `timing.json` (aggregates and 8 sample routes), produced by `scripts/usefulness-timing.mjs`. Playback logic was read from `apps/web/components/routePlayback.ts`, `apps/web/components/WayfindingApp.tsx` (lines 273-275, 303-347, 308-396), and `apps/web/components/map-render/routeReveal.ts`. No browser run was done (none requested).

## How playback maps time to distance (verified in code)

- Global progress is linear in wall-clock time: `next = (now - start) / durationMs` in a requestAnimationFrame loop. No easing.
- Each floor part has duration `clamp(lengthDrawingUnits / 0.25, 900, 9000)` ms (`playbackDuration`, speed 0.25 units per ms). Inside a part, progress is linear in arc length (`routeReveal` uses the raw arc-length stations).
- Floor changes add a fixed 200 ms transition part with no distance (`FLOOR_TRANSITION_LEAD_IN_MS`).
- So time to distance is not constant across a route. Measured over 28,494 floor parts in routed cases:

| Part class | Parts | Share | Effect |
|---|---:|---:|---|
| Clamped to 900 ms minimum (length < 225 units) | 2,064 | 7.2% | slower than 4 ms per unit |
| Clamped to 9000 ms maximum (length > 2250 units) | 332 | 1.2% | faster than 4 ms per unit |
| Unclamped | 26,098 | 91.6% | 4 ms per unit |

Measured speed across timed parts: median 4.0 ms per unit, minimum 2.8, maximum 387.

## Where each instruction falls

- Turn positions use the arc length of the raw edge geometry at the turn vertex, converted to time with the part's own duration (the same mapping the arrow uses).
- Fraction of route length (drawing length of floor parts): median of timed turns 0.5.
- The first turn is often near the start. The start node sits 0.17 units from the first junction in the GF example, so the first turn is at about 0.0001 of the route (t = 1 ms) and the start line is still being spoken.
- Route samples: in the GF example (single floor, 4,911 ms total), turns are at 962 ms (0.20) and 4,910 ms (0.9997). Nearly the whole route is a single corridor run, so 1.1 s of speech fits. In the first sample route in `timing.json` (start, two left turns, arrival), a cue at each point would collide 3 times, because the first turn is 1 ms after the start cue.

## Speech length (estimate, not measured)

Assumed 2.5 words per second plus 0.3 s engine latency, for both en and ar. These are estimates to pick the lead time, not measured voice timings. Measure with real `speechSynthesis` before relying on them.

| Instruction | en words | en estimate | ar words | ar estimate |
|---|---:|---:|---:|---:|
| left, right | 2 | 1.1 s | 2 | 1.1 s |
| slight-left, slight-right | 3 | 1.5 s | 4 | 1.9 s |
| continue | 2 | 1.1 s | 3 | 1.5 s |
| stairs, elevator, enter-corridor | 3 | 1.5 s | 2 | 1.1 s |
| destination-left, destination-right | 6 | 2.7 s | 3 | 1.5 s |
| start, arrival | 6 | 2.7 s | 4 to 5 | 1.9 to 2.3 s |

## What happens if every instruction were voiced

Simulated on the same timeline with no lead time (each cue at its node time):

- Cue overlaps (a cue starts before the previous utterance would finish): 209,289 across 16,452 timed routes, about 12.7 per route.
- The app's `speak()` calls `stop()` first, so an overlapping cue cuts off the previous one rather than queueing.

## Proposed mapping (playback progress to current instruction)

Add a pure function next to `playbackPlanPosition` in `routePlayback.ts`:

1. At route build time, for each instruction compute `nodeMs` from the arrow's arc position and the part durations (same formula as the arrow). `start` is 0; `arrival` is the total duration; a stairs, elevator or escalator instruction is the start of its transition part.
2. `announceMs = max(0, nodeMs - (speechMs + marginMs))`, with `speechMs = words / 2.5 * 1000 + 300` and `marginMs = 500` (estimates above). Store as a sorted array.
3. Current index at playback time `elapsed = progress * totalMs`: the last `i` with `announceMs[i] <= elapsed`, or 0.
4. Captions: show `instructions[index].text[language]` (not the whole list). Mark the active `<li>` with `aria-current="step"`. Keep the full list for reading.
5. Voice: speak only when the index increases during forward playback (not on every frame and not on scrub backwards). Replace the current effect that speaks `transitionInstruction` or `routeInstructions[0]` and the last instruction, at `WayfindingApp.tsx` line 347.
6. Overlap rule: if the next cue's `nodeMs` is closer than the current speech length, skip the lower-value cue (a `continue` or `slight-*` before a full turn) so the cut-off case does not occur.
7. Seek and pause: recompute the index from the new progress; speak nothing on seek; `stop()` on pause (the existing `useEffect` already stops speech when journey state changes).

Lead size: median 400 drawing units, 90th percentile 500, maximum 1,142 (from `timing.json`, `leadDistanceUnits`). That is the distance the arrow travels during the lead at the median speed. Real walking speed is not known; scale is unconfirmed.

## Gaps in this measurement

- 126 routes (0.8% of 16,578) were skipped for timing because the turn list or floor-part count did not line up. Cause not analysed.
- Timing covers start, arrival, stairs/elevator/escalator and every turn cue. `continue` and `enter-corridor` cues are not timed in this pass, so the collision count excludes them.
- The 0.25 units per ms speed is the app's playback pace, not a walking speed. It sets how the cue lead converts to distance, not how long a visitor takes.
