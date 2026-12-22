# Idle reset and ad screen

<div dir="rtl" lang="ar">الشاشة اللي محدش بيلمسها 20 ثانية ترجع للبداية وتعرض الإعلانات، وأي لمسة تقفل الإعلانات من غير ما تدوس على اللي تحتها.</div>

## What it does (screens only)
- The count (`idleSeconds`, default 20, 10 to 120) starts from the last input, or from the arrival of a route. A playing route, the floor-change notice, a sign-language video and the spoken card hold it (a voice or video for 3 minutes at most).
- In the last 5 seconds of an open route: "Touch to keep your route".
- "More time" in the accessibility panel multiplies the wait by 3.
- Then everything resets, language included (`defaultLanguage`), and published ads play in CMS order. Images and muted video, 3 to 120 seconds each, whole picture with black bars.
- The touch or key that wakes the screen does nothing else.
- Ad files are kept on the screen, so a lost network does not stop ads already fetched. The map stops drawing under the ads.

## How it was made
Plan phase 2, tasks T101 to T108 and T411 to T413, branch `feat/mall-ads`, merged into `feat/mall-kiosk-features` (7b40a3d). Decisions D080 to D083 (D080 replaces the 90 s timer of D049).

## Files (under `apps/web/`)
| File | Role |
| --- | --- |
| `lib/idle-controller.ts` | Idle rules as a pure state machine |
| `components/idle/ScreenIdle.tsx`, `IdleNotice.tsx`, `idleStore.ts` | Input, reset, last-seconds line |
| `components/ads/AdLayer.tsx` | Full-screen ads and waking |
| `lib/ad-loop.ts`, `lib/ad-cache.ts` | Order, timing, stored files |
| `components/admin/venue/tabs/AdsTab.tsx`, `lib/venue/ads.ts` | CMS tab and rules |
| `lib/media-range.ts`, `app/api/media/[name]/` | Streaming with `Range` (needed by Safari) |

## How to try it
1. Set up as in `docs/mall/base.md`.
2. In `/cms`, Ads tab: upload a picture and a video, set the seconds, Publish.
3. Open `http://localhost:3000/`, do not touch it for 20 seconds, then touch it. A screen that is already open takes up to 5 minutes to get new ads; reload it to get them at once.

Tests: `tests/unit/idle-controller.test.ts`, `ad-loop.test.ts`, `ad-cache.test.ts`, `media-range.test.ts`; `tests/integration/screen-idle.test.tsx`, `ad-layer.test.tsx`; browser: `tests/e2e/idle-ads.qa.spec.ts` (needs its own server with throw-away stores, see its header).

Limits and what was not proven: `docs/KNOWN_ISSUES.md`, "Mall features".
