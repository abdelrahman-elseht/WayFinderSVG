# Points without a block

<div dir="rtl" lang="ar">أي حاجة ملهاش بلوك (ATM، مخرج، استعلامات، ملصق QR، الشاشة نفسها) بتتحط كنقطة على الرسم من لوحة التحكم، والسيستم بيوصلها بأقرب ممر.</div>

## What it does
- CMS Points tab: press the floor drawing to place, drag to move. It says at once if the point is linked or cannot be reached. An unreachable active point cannot be published.
- A point with a type (ATM, exit, security, information, toilets, prayer room), or with neither QR sticker nor screen, is in search and the lists, has a marker and a card, and can be a start or a destination. A bare QR or screen point is only a starting place.
- A screen with `/?screen=<id>` starts at the point carrying that id.
- A point needs its name in English and Arabic before it can be published (a shop needs only one).
- A deleted published point's id is never used again, because it may be printed.
- Room-to-room routes are unchanged by points. "Verified accessible routes only" finds no route to a point, since nothing about its link is verified.

## How it was made
Plan phase 1, tasks T201 to T207, branch `feat/mall-points`, merged into `feat/mall-kiosk-features` (43a7dfb). Decisions D070 to D072. The choice of a point of its own over borrowing the nearest room's door was tested on the real graphs (spec section 3).

## Files
| File | Role |
| --- | --- |
| `packages/routing/src/attach-point.ts` | Join a point to the graph |
| `apps/web/lib/point-linking.ts`, `point-graph.ts`, `venue-points.ts` | Link rules, graph per route, server check on Publish and on send |
| `apps/web/lib/places.ts` | A point behaves like a room |
| `apps/web/components/map-render/PointMarkers.tsx`, `room-popup/PointCard.tsx` | Marker and card |
| `apps/web/components/admin/venue/tabs/PointsTab.tsx`, `PointsMap.tsx` | CMS |
| `apps/web/lib/venue/points.ts` | Rules of the record |

## How to try it
1. Set up as in `docs/mall/base.md`.
2. In `/cms`, Points tab: add a point near a corridor, choose a type, name it, Publish.
3. Reload the map, search for the name, press Go here.

Tests: `tests/unit/attach-point.test.ts`, `point-graph.test.ts`, `venue-points.test.ts`; `tests/integration/venue-points.test.tsx`, `cms-points-tab.test.tsx`. Sample points in `tests/fixtures/venue-points.ts` are test data, not real positions.
