# D7 notes: per-cause attribution

## Harness
- `locator.click()` scrolled the nested directory scroller; replaced by `clickVisible` (mouse click at the centre of the visible part, throws if the page scrolled). Target room `nth(5)` is clipped in the new layout; `nth(3)` is used.
- Playwright `getByRole(...).waitFor()` polls the accessibility tree: a 40-50 ms main-thread task at 3x CPU that inflated the select long task. Replaced by the CSS selector `.rp-go`.

## Causes found (traces in traces/, CPU profiles in traces/prof/)
| Cause | Before | After |
|---|---|---|
| Cold shader compile from the animated tab `box-shadow` (GPU raster 100-130 ms at dialog time; absent in a warm profile) | present on fresh profile | rule removed from the transition |
| RoomPopup `measure()` forced layout in the select tap | 17-20 ms | in ResizeObserver/rAF |
| Card description clamp check forced layout | ~5 ms | ResizeObserver |
| Dialog `focus()` on mount (forced style/layout) | 32-35 ms inside Go here | next frame |
| Focus restore on dialog unmount | ~18 ms inside the choice tap | next frame |
| `buildRouteSteps` + `planSteps` + `stretchParts` at choice | ~10 ms | cached; idle-prepared during the dialog |
| `replaceState` for `floor=` on the floor change | ~14 ms | idle slice |
| Pop-up markup and mount inside the select tap | ~25 ms | deferred render |

Result (S8 cold, median of 5): select long task 57 to 0 ms, Go here to dialog 110 to 91 ms, no long task while the dialog is open (2.5 s dwell). Pixel diffs against the base build: 0 px in idle, selected, dialog and route shots (pixels/pixdiff.txt). Console: one 404 resource error, identical on the base build.

## Unmet lines and where the time goes
- Choice to route 191 ms (goal 100). Profile of the choice phase (traces/prof/np2-choice): four tasks of 32-41 ms: WayfindingApp render ~15 ms, a forced layout ~10-13 ms, three.js `setProgram` three times ~30 ms (a program is compiled or linked at choice time), floor-layer work (BlockBatch, RoofNames, DoorLeaves) ~20 ms. The playback inputs that choice-prep precomputes were ~10 ms of that. Options: warm the target floor's three.js programs while the dialog is open (idle-sliced; not done), fewer cascaded state renders after the choice. Not attempted in this slice.
- S2 floor switch to first frame (during playback): base 65 ms, D7 builds 85-116 ms. Bisect (compare.md): the popup deferral and the RoomPopup measure change each cost about 20 ms in this metric, but with every D7 behaviour change reverted the rebuilt tree is still at 83-85 ms against 65 ms on the base build, and a second server for the base build gives 65, so the remaining ~20 ms is not from the server and not from any one D7 change I could isolate. Root cause not found. This breaks the 5% line for S2.
- kiosk-catalogue lives at tests/unit/kiosk-catalogue.test.ts (1/1 pass).
