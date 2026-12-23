# apps/web/components/route-card

The "on the way" card of the main kiosk screen (design 2A, decision D164). It takes the place of the caption strip, the route bar and the docked directions panel there. Low reach and phones keep their own route screens.

- `RouteCard.tsx`: progress line, arrow square, place and step number, current and next step, Pause / Continue / Play / Done, Whole map / Follow the route, the quick button's other-floor line, Play again, End, partial-route and detour lines, finding and "no route" states. Keeps one height for all steps and tells the map how much it covers.
- `RouteSteps.tsx`: "All steps": the list with the current step marked and the notes of the route. `RouteCard.tsx` sizes it so it stays under the header.
- `route-card.css`: the look, the sizes (tokens), what hides while a route is shown, and the part of the map left free.

Step sentences come from `../RouteCaptions.tsx` and `../../lib/route-steps.ts`, the slider from `../RouteScrubber.tsx`, playback from `../WayfindingApp.tsx`.

On arrival the destination's room card loses "Go there": `../WayfindingApp.tsx` passes `arrived` to the pop-up, `../room-popup/GoButton.tsx` owns the focus.

Tests: `tests/integration/route-card.test.tsx`.
