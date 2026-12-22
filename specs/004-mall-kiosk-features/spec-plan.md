# Mall kiosk features: spec and plan

Status: plan only, nothing built. Base: `opt/optimisation01` at `c8b6e24`. Branch: `feat/mall-kiosk-features`. Date: 2026-12-22. Requested by the product owner.

<div dir="rtl" lang="ar">

## الملخص بالعربي

**الهدف:** نحوّل الأبلكيشن لمنتج ينفع يتباع لأي مول، ونثبت إنه شغال على مبنى NAID الأول. المعامل والغرف بتتعامل كأنها محلات.

| الفيتشر | الهدف | أهم القرارات |
| --- | --- | --- |
| **1. الريست وشاشة الإعلانات** | الشاشة تجهز للزائر اللي بعده وتعرض إعلانات | 20 ثانية بعد وصول المسار للوجهة، وأي لمسة تعيد العداد. في آخر 5 ثواني يظهر سطر "المس الشاشة عشان المسار يفضل". الإعلانات تلف في لوب، والمول يحدد مدة كل إعلان. الخريطة ترجع للبداية في الخلفية. |
| **2. نقاط على الخريطة** | الـ ATM وبوابات الخروج والأمن وأماكن الـ QR من غير بلوك | كل حاجة ليها نقطة خاصة بيها، والسيستم يوصلها بأقرب ممر لوحده. |
| **3. الموبايل والـ QR** | الخريطة تفتح من غير تطبيق، والمسار يتنقل للموبايل | QR على الشاشة بينقل المسار، وQR ثابت في الممرات بيعرّف "أنت هنا". الموبايل مفيهوش ريست. |
| **4. لوحة التحكم** | المول يدير المحلات والإعلانات والـ QR بنفسه | المحل الجديد بيتحط على بلوك موجود، والاسم يظهر زي ما اتكتب، وزرار نشر واحد لكل ده. |
| **5. أزرار المرافق** | لمسة واحدة لأقرب دورة مياه أو مصلى أو ATM أو أمن واستعلامات أو خروج | الزرار يختفي لو مكانه لسه متحددش. |
| **6. الإحصائيات** | أكتر المحلات بحثًا، أكتر نقاط QR، وأوقات الذروة | أرقام بس، من غير بيانات شخصية. |
| **7. الإغلاق المؤقت** | محدش يتبعت لأسانسير عطلان أو ممر مقفول | كل أسانسير بيتقفل لوحده والتاني يشتغل مكانه، والدخول والخروج من نفس الأسانسير: اليمين يفضل يمين في كل الأدوار. الإسكاليتور ليه نود للطلوع (اليمين) ونود للنزول (الشمال)، ولو اللي في اتجاه الزائر مقفول يروح للأسانسير. لو فيه مسار بديل بيظهر، ولو مفيش، المحل يظهر برسالة صيانة و3 أماكن مشابهة متاحة. الفتح بإيد المول، وفيه تنبيه لما الميعاد المتوقع يعدّي. |
| **8. العروض** | الزائر يشوف عروض النهارده ويوصل للمحل بلمسة | المول يختار أنهي محلات تعرض. العرض يظهر ويختفي بتاريخه، والقسم يختفي لو مفيش عروض. |

**بره النسخة دي:** رسم البلوكات تلقائيًا من الـ CAD أو الـ SVG، وكاتيجوريز خاصة بكل مول، وبيع الإعلانات وفواتيرها.

**مطلوب قبل التشغيل، مش قبل البرمجة:** أماكن الـ ATM وبوابات الخروج ومكان الشاشة نفسها في NAID، والدومين اللي هيتطبع في الـ QR. القايمة الكاملة في قسم 15.

</div>

## 1. Goal

Turn the B03 (NAID) wayfinder into a product a mall can buy, and prove every feature on NAID first. Labs and rooms play the part of shops: they are the same thing in the code, blocks with a name and a category.

The version succeeds when all eight features below work in the NAID building, on the big screen and on a visitor's phone.

### Decisions already made by the product owner (2026-12-22)

| # | Decision |
| --- | --- |
| S1 | Build for NAID now; the mall product is sold later. Labs and rooms are treated as shops. |
| S2 | All requested features are in this version. |
| S3 | Each venue can be hosted on the internet or on a server inside the building, and switching must be easy. |
| S4 | The idle count starts when the route display reaches the destination. After **20 seconds** ads start in a loop. Any movement or touch restarts the count. Meanwhile the wayfinder has gone back to its start view, so a touch begins from the start. |
| S5 | The mall sets how long each ad shows. |
| S6 | The mall chooses whether ads show on the screen only or on phones too. |
| S7 | A new shop is placed on an existing block. Drawing blocks from CAD/SVG automatically is a later idea. |
| S8 | With no route open, the 20 seconds count from the last touch. |
| S9 | Phones have no indoor positioning: the visitor follows steps, and scanning any fixed QR updates the position. |
| S10 | Analytics are counts only, with no personal data. |
| S11 | Things without a block (ATM and similar) must not need a purpose-built block. |
| S12 | A shop cut off by a closure stays visible with a maintenance message and no route, plus three suggestions of similar places that are available. |
| S13 | Closures are reopened by hand. Staff enter an expected end, and the CMS reminds them once it passes. |
| S14 | The mall chooses which shops may show offers. |
| S15 | The one lift node on the map stands for **two lifts** side by side. Each gets its own node. When one is out, the other takes over by default. The lift a visitor enters on one floor is the lift they leave on the other. Facing the doors, the **right lift is the right lift on every floor**. Floor 02 has no other lift or stairs for visitors. |
| S16 | Escalators get the same treatment: one node for the escalator going **up** and one for the escalator going **down**. In many malls the two are not next to each other. At NAID the one on the **right goes up** (Escalator 2) and the one on the **left goes down** (Escalator 1), seen from the bottom facing up, as the app was already built. |

### Decisions made in this plan (change any of them before its phase starts)

| # | Decision | Why |
| --- | --- | --- |
| P1 | ATMs, exits, desks and QR spots are **points of their own**, linked to the nearest walking path. | Tested on the real graphs, section 3. |
| P2 | A page is a **screen** or a **visitor page** by its address, never by its size. | A phone must not reset while its owner is walking. |
| P3 | On phones an ad is one small closable image at the bottom, never while a route is open. | Video costs the visitor data and hides the map. |
| P4 | A "coming soon" block shows its name and badge but cannot be a destination. | There is nothing to arrive at yet. |
| P5 | Nearest means the same floor first, then the reachable floor with the shortest walk. | Lift and escalator edges cost 0, so plain distance would send people to another floor. |
| P6 | "Exit" is a way out for visitors, not an emergency evacuation route. | The app has no evacuation data. |
| P7 | In the last 5 of the 20 seconds a small line beside the route says "Touch to keep your route". The timing does not change. | Someone lifting a phone to scan the route code is not touching the screen, and the ads would cover the code. |
| P8 | Points, shops, ads, closures, offers and venue settings live in **one file with one Publish**. | Staff press one button, all screens update together, and the map data stays cached. Closures are the one exception: they take effect at once (section 11). |
| P9 | If the escalator in the visitor's direction is closed, they get the lift, never the escalator running the other way. | An escalator works in one direction only. |

## 2. What exists today

| Need | Today | Where |
| --- | --- | --- |
| Reset | Silent after 90 s (x3 with "more time"). Runs only with a destination, selection, custom start or an accessibility option. Leaves language, the accessible-only filter, Browse/Navigate mode, the side panel and a bare floor change as they were. | `components/a11y/settings-model.ts` (`IDLE_MS`), `QuickActions.tsx`, `resetKiosk` in `WayfindingApp.tsx`, D049 |
| Ads, QR, handoff, analytics | Nothing. | |
| Start position | All three kiosks have `nodeId: null`, `status: unknown`. The default start is Main Entrance (G-01) and the app makes no "you are here" claim. | `data/buildings/B03/*.json` |
| Address | Only `?floor=`, which playback also writes. `WAYFINDING_KIOSK_ID` picks a kiosk record for the whole server. | `app/page.tsx`, `WayfindingApp.tsx` |
| Search | Covers the floor on display only. | `listedFloorRooms` in `WayfindingApp.tsx` |
| Phone layout | An older stacked layout under 800 px, not measured on phones. | `globals.css`, `kiosk.css` |
| CMS | One studio at `/cms` with Rooms, Floor colours and Kiosk settings. GF and 01 only. Names are read-only. | `components/admin/*`, `lib/content-store.ts` |
| Media | In-browser AVIF and 720p video compression, 20 MB server cap. The media route reads the whole file and ignores `Range`. | `lib/media-compress/*`, `lib/media-upload.ts`, `app/api/media/[name]` |
| Closed paths | The router skips edges marked `closed`. The lift status can be set only when a landing is first added in `/admin`, so there is no quick way to close or reopen one. | `packages/routing/src/index.ts`, `NavigationEditor.tsx` |
| Lifts to floor 02 | One shared node per floor, "Lift 5" on GF and 01 and a lobby point on 02, although two lifts are drawn on every floor. | `multi-floor-navigation.ts` (`b03LiftPairs`), `*.graph.json` |
| Escalators | Two are drawn on GF and 01, but the map has one node per floor, used in both directions. On GF it stands in front of Escalator 2 and on 01 in front of Escalator 1. The joined link is always written as two-way. | `multi-floor-navigation.ts` (`bidirectional: true`), `*.graph.json` |
| Availability | In the data contract, but no visitor component reads it. G-28 Clinic is marked unavailable and can still be a destination. | `Room.availability` |
| Storage | JSON files under `.data/`, atomic writes, a revision and a lock file. A lock left by a power cut is never cleared, so that store can no longer be saved. | `lib/atomic-file.ts`, `lib/*-store.ts` |
| Updates | A publish reaches tabs in the same browser at once. Another screen sees it on reload, or when it happens to fetch a floor with an old revision. | `WayfindingApp.tsx`, `KioskSettingsPanel.tsx` |
| Admin access | One basic-auth user, password of 5 characters or more. `proxy.ts` covers `/admin` and `/api/admin`; `/cms` checks by itself. | `lib/admin-auth.ts`, `proxy.ts` |
| Network | No outside services are called and the server listens on all interfaces, so the same build runs on the internet or inside a building. | `package.json` |

Facilities in the data: toilets G-12, G-13, G-41, G-42, F-23, F-24, F-44, F-48, S-06, S-07; prayer rooms G-33, F-39; Security G-22; Reception G-27; Main Entrance G-01. There is **no ATM on any floor and no second exit**.

## 3. Points without a block: what was tested

Question: give an ATM its own node, or borrow the nearest block's node?

Test (2026-12-22, repository `findRoute` and wall checks, scratch script, not committed): 60 random walkable spots per floor. Each was joined by a straight line to the nearest path edge that the wall check accepted, and that edge was split at the joining point. Cross-floor routes were not part of this test.

| Floor | Linked | Routed from a room | Median distance to the path | Median distance to the nearest room's node |
| --- | --- | --- | --- | --- |
| GF | 56 / 60 | 55 / 60 | 21.3 | 84.8 |
| 01 | 58 / 60 | 58 / 60 | 18.9 | 62.0 |
| 02 | 57 / 60 | 57 / 60 | 13.0 | 64.0 |

(Drawing units; the plans have no confirmed scale.)

Result: a point of its own. Borrowing a shop's node would end the route three to five times further away, at that shop's door, and it would move or break when the shop changes. About 1 spot in 20 cannot be linked, so the CMS tests the link while placing a point and refuses a spot that fails.

## 4. Shared foundations

### 4.1 Page role (P2)

- `/?screen=<screenId>` is a **screen**: reset, ads and handoff code are on.
- An address on `localhost` is also a screen, so today's `kiosk.cmd` setup keeps working.
- Everything else is a **visitor page**, always including `/q/…` and `/r`: no reset, no full-screen ads. There is no server-wide switch, because one server can serve both screens and phones.
- A screen starts at the point that carries its `screenId`. If there is none, it uses `WAYFINDING_KIOSK_ID`, then the current default. Reset returns to that same start and floor.

### 4.2 The venue file (P8)

`.data/venue/B03.json` holds `settings`, `points`, `places` (shops), `ads`, `closures` and `offers`, each validated, as one draft and one published version with one revision. The existing settings and content files are not changed, so going back to the previous release only means this file is ignored.

| Setting | Default | Rule |
| --- | --- | --- |
| `idleSeconds` | 20 | whole number, 10 to 120 |
| `defaultLanguage` | `en`, as today | `ar` or `en`; where a screen returns after reset |
| `adsEnabled` | true | |
| `adsOnPhones` | false | |
| `publicBaseUrl` | `null` | `https://` origin with no path. While null, QR features are hidden and the CMS says why. |
| `timeZone` | `Africa/Cairo` | valid IANA zone, used to display peak hours |

`GET /api/venue` returns the published part as a small response with an `ETag`. The page and the route worker combine it with the map data themselves, using pure functions. Map data therefore keeps its long-term cache: renaming one shop does not make phones download a floor again (floor 01 is about 122 KB compressed).

### 4.3 Updates reach every screen

An idle screen asks for `/api/venue` every 5 minutes, with or without ads. The answer also carries the revisions of room content, settings and navigation, and the build id. The screen refreshes only when idle, and does a full reload when the build changed. A failed request changes nothing on screen. Closures are the exception to waiting for an idle screen, see section 11.

The request carries `screen=<id>`. The server keeps the last time each screen was seen, and the CMS shows "Not seen for 15 minutes".

### 4.4 Hosting (S3)

One build, two ways to run it. Switching a venue means copying `.data/`, setting the environment and pointing the venue's domain at the new server. Printed codes carry the domain, so they keep working **only if the venue uses a domain name, never an IP address**.

An in-building server also needs HTTPS, because browsers give the CMS `crypto.randomUUID` and WebCodecs only on HTTPS or localhost. Its certificate must be issued and renewed through DNS, since the internet cannot reach the server, with a warning before it expires. The domain must resolve inside the building and visitors must be on its Wi-Fi.

**Phase 0 tasks**

- [x] **T001** Read `AGENTS.md` and its linked documents. Record baseline results of typecheck, unit, data and browser tests, and the performance numbers used later.
- [x] **T002** Bring in the merged result of `opt/optimisation01`, which another task still changes.
- [x] **T003** `lib/venue-store.ts`, `GET /api/venue`, the admin route and a CMS panel for the settings above, with one Publish and an "unpublished changes" marker.
- [x] **T004** Page role and screen start (4.1). Tests: a phone on `/`, `/q/x` and `/r` never resets, also on a server that serves screens.
- [x] **T005** Polling, refresh and last-seen (4.3). Clear `?floor=` on reset and keep `screen`, otherwise the refresh returns to the last visitor's floor.
- [x] **T006** Stale lock: write a time into the lock file and take it over after 30 s. Test a kill during a write.
- [x] **T007** Sign-in protection in shared auth code, so `/cms` is covered too: slow down failed attempts rather than locking the account. Warn about passwords under 12 characters, and require 12 only when the server is marked public, so existing installs are not locked out.

## 5. Feature 1: reset and ad screen

**Goal.** A screen left alone is clean for the next visitor within 20 seconds, and earns money while nobody uses it.

**In scope.** The count, a full reset, the ad loop, waking up, the "more time" option.
**Out of scope.** Selling ads, prices, invoices, scheduling by date or hour, sound (ads are muted), motion or camera detection.

**Behaviour**

1. The count starts when route playback reaches the destination. A playing route and the floor-change notice never expire. With reduced motion the route appears complete at once, so the count starts then.
2. With no route open, or with a paused route, it counts from the last input (S8).
3. Pointer, touch, wheel and key input restart the count from zero (S4).
4. In the last 5 seconds of an open route the line from P7 shows.
5. "More time" in the accessibility panel multiplies the wait by 3 (60 s).
6. When the count ends, everything resets: route, start, selection, search, category, Browse/Navigate mode, accessible-only, side panel, floor, zoom, accessibility options, and language to `defaultLanguage`. The Reset button a visitor presses keeps the language, as today.
7. If ads are on and at least one is published and loaded, the ad layer covers the reset page. Otherwise the clean start page shows.
8. Ads play in the CMS order, then repeat. An image stays for its set duration. A video plays muted for its set duration, repeating if it is shorter.
9. The first touch only removes the ad layer. It must not also press what is under the finger (the same class of bug as D063).
10. The next ad is loaded before the current one ends. An ad that fails to load is skipped, never shown as a blank screen. A lost network keeps the loaded ads playing.
11. While ads show, the map does not render.

**Tasks**

- [x] **T101** `lib/idle-controller.ts`: the idle logic as a pure state machine, moved out of `QuickActions.tsx`. Tests with a fake clock for rules 1 to 5.
- [x] **T102** Run it always on a screen and never on a visitor page.
- [x] **T103** Separate the idle reset from the manual reset, and cover every item in rule 6. `tests/e2e/floor-01.qa.spec.ts` expects Arabic to survive a manual reset.
- [x] **T104** `components/ads/AdLayer.tsx`, loaded lazily: loop, two preloaded slots, skip on error, no cross-fade with reduced motion.
- [x] **T105** Wake-up: hold the touch until its click has been swallowed, as `FloorChangeNotice.tsx` does. Test: a touch over a room does not select it.
- [x] **T106** Any key wakes the page, the layer has a bilingual label, and focus lands on the first control.
- [x] **T107** Stop the map canvas and route warm-up while ads show. Confirm there are no draw calls.
- [x] **T108** The last-5-seconds line (P7), also read by screen readers.

**Accepted when** ads start 20 s (± 1 s) after arrival with no input; a touch at 19 s gives a new 20 s; the page after waking equals a fresh load; an 8-hour loop of mixed ads on the real kiosk does not grow memory steadily.

## 6. Feature 2: points on the map

**Goal.** Put an ATM, an exit, a desk, a QR sticker or the screen itself anywhere people can walk, without drawing a block.

**In scope.** One kind of record for all of them, linking to the walking graph, a small marker, search, and use as a start or a destination.
**Out of scope.** Editing corridors (that stays in `/admin`), blocks for points, measured distances.

```ts
type VenuePoint = {
  id: string;                      // short, permanent, never reused: printed inside QR codes
  floorId: 'GF' | '01' | '02';
  point: [number, number];
  link: { edgeId: string; at: [number, number] };  // worked out and checked when publishing
  name: { en: string; ar: string };
  facility?: FacilityType;         // atm | exit | security | info | toilet-men | toilet-women | prayer
  qr: boolean;                     // may be printed as a "you are here" code
  screenId?: string;               // the big screen that stands here
  active: boolean;
};
```

**Rules**

- Points never enter `data/buildings/**` or the `/admin` graph. They are recorded as placed by an administrator, not as drawing evidence.
- Publishing finds the nearest **corridor** edge whose straight link passes the wall check, and stores it. The check is strict on all floors, with a small clearance, against both the full walls and the rounded walls that visitors receive (`PUBLIC_WALL_DECIMALS`). Floor 02 rejects its whole graph if one edge fails, so an unchecked link would stop every route there.
- The page splits that edge, only in the graph of a route that uses the point (D070), and adds the point as a `candidate` node with a `corridor` link of `unknown` accessibility. Door edges are not split, because that would remove the final "on your left / right" instruction for that room.
- The edge named `unverifiedLiftConnector` in `multi-floor-navigation.ts` is never split. Some lift routes remove it by id. The rule goes away if T808 removes that special case.
- A route to a point ends with "You have arrived".
- Publishing navigation from `/admin` checks all links again. A point that no longer links is hidden from visitors and reported in the CMS.

**Tasks**

- [x] **T201** `packages/routing/src/attach-point.ts`: two pure functions, find a link and apply a link. Tests: straight edge, bend, on a node, blocked by a wall, passes full walls but not rounded ones, protected edge, two points on one edge.
- [x] **T202** Apply links in the page and in the route worker from the same function, for same-floor and cross-floor graphs.
- [x] **T203** A test in the normal suite that adding points leaves room-to-room routes unchanged in status, length, line **and instructions**. The existing parity harness is opt-in and compares neither instructions nor steps.
- [x] **T204** `lib/places.ts`: a start or destination is a room **or** a point. Today both are looked up in the room list only.
- [x] **T205** Points appear in search and in the destination list, except QR-only and screen points. Search covers all floors and shows the floor beside each result.
- [x] **T206** Marker and small card (name, floor, Start here, Go here) in both languages, by keyboard and in Low reach.
- [x] **T207** `Points` tab in the CMS on the floor drawing: click to place, drag to move, live "linked / cannot be reached", type, names, switches. Deleting a printed point retires its id.

**Accepted when** a point in a corridor works as start and destination on all three floors and between floors; a spot that cannot be linked cannot be published; all current route tests still pass.

## 7. Feature 3: phone map and QR codes

**Goal.** A visitor scans a code and has the map, or the route already drawn on the big screen, on their phone in seconds, with nothing to install.

**In scope.** Phone layout, handoff code, fixed codes, resuming a route after another scan.
**Out of scope.** An app, live positioning, offline use, a scanner inside the page (the phone's camera does it), notifications.

| Code | Address | Meaning |
| --- | --- | --- |
| Handoff | `/r?f=<start>&t=<destination>&v=<which lift or escalator>&a=<accessible only>&l=<language>` | The route itself. Nothing is stored on the server. |
| Fixed point | `/q/<pointId>` | "You are here" at that point |

**Behaviour**

1. The handoff code shows beside the route on a screen once a route is ready. The phone calculates the same route from the same data and opens it ready to follow.
2. A phone shows the current step large, with next and back, the map and the floor. It moves on when the visitor taps, not by itself.
3. A fixed code opens the map with "You are here: <name>" and the start set, in the phone's own language.
4. A camera scan opens a **new** browser page, so the unfinished destination is kept in `localStorage` for 2 hours, and the page offers "Continue to <destination> from here". Without that saved item (another browser, or private mode) the map simply opens at the point.
5. Both addresses are pages, not redirects. The visit is counted by the page itself, so link previews are not counted.
6. A retired or unknown code opens the map with a short notice, never an error page. Ids are checked against the published lists and anything else is ignored.
7. If the phone cannot draw the 3D map, it shows the flat floor picture with the steps.
8. "You are here" is said only for a published point, because a person placed it and checked the sticker. The Main Entrance default keeps its current wording.

**Speed.** The product owner's standing request is a smooth page on 3G and weak phones. The app was tuned for the kiosk, so T301 measures first. Targets to confirm against that baseline, on a mid-range Android at 1.6 Mbps and 150 ms: first useful screen in 3 s, map in 5 s, route in 7 s, second visit in 2 s.

**Tasks**

- [ ] **T301** Measure the current page on that profile and on a real Android and iPhone. Correct the targets if the baseline shows they are wrong. (Measured in Chrome, `docs/mall/phone-qr.md`; real phones still open.)
- [x] **T302** Phone shell: map first, search as a bottom sheet, large step card, one-hand controls, Arabic layout, 360 to 430 px.
- [x] **T303** Load less on phones: only the start and destination floors, no kiosk furniture, no Low reach, and ad code only when `adsOnPhones` is on.
- [x] **T304** `lib/route-link.ts`: write and read the handoff address. Tests: every field, unknown ids, tampered values, both languages.
- [x] **T305** `/r` and `/q/[id]` pages, including retired codes.
- [x] **T306** `lib/qr.ts`: SVG codes made locally with a small encoder (`qrcode-generator`; needs approval before install). No outside QR service.
- [x] **T307** Handoff panel on the screen and in Low reach, large enough to scan at arm's length.
- [x] **T308** Resume after a second scan (rule 4), with expiry and "Forget this route".
- [x] **T309** Phone ad banner (P3).
- [x] **T310** Flat fallback for phones without WebGL.
- [ ] **T311** Before any code is printed: prove the chosen hosting on real phones, including the in-building certificate if that is NAID's choice.

**Accepted when** an Android and an iPhone camera both open a cross-floor route from the screen that matches it step for step; scanning a second point continues to the same destination; leaving a phone untouched for 10 minutes loses nothing.

## 8. Feature 4: shops, ads and QR in the CMS

**Goal.** Mall staff run the content themselves, without a developer.

### 8.1 Shops

**In scope.** Give a block a shop name, logo, category and status, and clear it again, on all three floors.
**Out of scope.** Drawing, splitting or merging blocks (S7), category lists for each mall (the nine existing categories are used), several staff accounts, shop owners signing in.

- A `Place` record per block: `name`, `category`, `logo`, `description`, `photo`, `status: open | coming-soon | vacant`. No record means the block shows its drawing data, as today. The drawing data is never changed and the CMS always shows the original code and name.
- A block with a record uses the record for **everything a visitor reads or hears**: search, lists, roof name, card, photo, description, speech and route steps. An empty field shows nothing; it never falls back to the previous occupant's text or photo.
- The name shows exactly as typed. It skips the title-case rule (`ZARA` must not become `Zara`) and the hide rules in `listing-visibility.ts`, which would remove any shop with "store", "kitchen" or "lobby" in its English name. It also wins over an old sticker label.
- Block height keeps following the drawing data, so a new category does not flatten a block.
- "Coming soon / قريبًا" shows on the card, in lists and on the map, and cannot be a destination (P4). `vacant` blocks stay on the map without a name and leave the lists.
- Clearing a shop lists what will be removed before it happens, including its offers.

- [x] **T401** `applyPlaces()`: one pure function used by the page for lists, map and speech. Extend `PublicRoomSummary` and its copy `DirectoryRoom` with logo, status, availability and facility, which do not reach the client today.
- [x] **T402** Tests with "Adidas Store", "ZARA", an Arabic-only search, a previous sticker label, and clearing back to the original.
- [x] **T403** `Shops` tab: add to a block, rename, category, logo, photo, description, status, clear.
- [x] **T404** Logo slot in `media-compress` (square, transparency kept), on the card and in lists. Logos on roofs only if measured to cost nothing on the kiosk.
- [x] **T405** Block `coming-soon`, `vacant` and unavailable rooms everywhere a destination can be chosen: list, select, card, keyboard, Low reach, link. This also makes G-28 Clinic stop being a destination, so update the tests that route to it.
- [x] **T406** Floor 02 in the CMS: content store path (every floor except GF shares one `.01` file when `WAYFINDING_CONTENT_STORE` is set), content API, CMS page, `app/page.tsx` and the navigation API, which all assume GF or 01.

### 8.2 Ads

- [x] **T411** `Ads` tab: upload, preview, `durationSeconds` (3 to 120), order, on/off, and the two switches (ads on, ads on phones). A video's duration starts as its own length.
- [x] **T412** An ad image slot sized for a full screen. Keep video at 720p unless the kiosk is measured to handle 1080p.
- [x] **T413** `Range` support and streaming in `/api/media/[name]`. Safari needs it to play video, and today the whole file is read into memory for each request.

### 8.3 QR generator

- [x] **T421** In the Points tab: preview, download as SVG, and a print page (A4 and A6) with the code, "You are here / أنت هنا", the point's name and floor.
- [x] **T422** Block printing while `publicBaseUrl` is empty or the point is not published. Warn that changing the address stops printed codes.

**Accepted when** a person who has never used the CMS can rename a block, add its logo, publish an ad and print a code using only the page; and a publish appears on a second idle screen within 5 minutes without touching it, with ads on or off.

## 9. Feature 5: quick-access buttons

**Goal.** One touch from the start page to the nearest toilet, prayer room, ATM, security or information desk, or exit.

**In scope.** Five fixed buttons at the bottom beside the accessibility button, on screens, phones and Low reach.
**Out of scope.** Opening hours, queues, emergency evacuation.

1. The buttons are Toilets, Prayer room, ATM, Security / Information, and Exit. A button is hidden while nothing of its type is published.
2. Toilets ask Men or Women, and Security / Information asks which one, with two large choices. If only one of the two exists, there is no question. The others go straight to the nearest.
3. Nearest follows P5 and respects the accessible-only filter. If accessibility is unknown, the filter gives its current honest message.
4. On the same floor the route starts at once. For another floor the usual lift or escalator choice opens first, as it does today.
5. The type comes from a point, or from a tag on a room. Rooms tagged at the start: the toilets, prayer rooms, Security, Reception (information) and Main Entrance (exit) from section 2.

- [x] **T501** `lib/nearest-place.ts`: one search per floor pair, using the same graph and options that a real route uses. Routes to floor 02 use a different graph and stricter checks than GF to 01, so one combined search would give wrong answers.
- [x] **T502** Facility tags on rooms in the venue file, seeded for B03 and editable in the CMS.
- [x] **T503** The button row: icon and text, 64 px targets, both directions, no overlap with captions, scrubber, floor switch or legend at 1080p, 4K, portrait and 390 px.
- [x] **T504** Voice, keyboard and Low reach.

**Accepted when** each button leads to the correct nearest place from ten chosen starts per floor, checked by hand on the plan; the chosen route equals the one "Go here" gives; the ATM button is absent until an ATM is placed.

## 10. Feature 6: analytics

**Goal.** Tell mall management what people look for, which codes are used, and when the building is busy.

**In scope.** Most searched shops, most used QR points, use by hour and weekday, a date range, CSV download.
**Out of scope.** Visitor identity, movement tracking, unique visitor counts, live view, ad billing.

| Count | When |
| --- | --- |
| `place-from-search` | A result is opened after typing. The typed text is never sent. |
| `route-start` | A route starts, by destination |
| `qr-scan` | A `/q/<id>` page has opened |
| `handoff` | An `/r` page has opened |
| `facility` | A quick button is pressed, by type |
| `session` | First input on a screen after a reset, or a phone opening the site when it has not in the last 2 hours. Drives peak hours. |

Counts are added up per **UTC** hour, type, item and source (screen or phone) in `.data/analytics/<year-month>.json`, and turned into local time only in the report, so a clock change or a corrected time zone does not spoil old numbers. There is no row per person, address, device id or cookie. The two-hour check happens on the phone itself. The server writes once a minute and on shutdown, so a crash can lose up to a minute.

The endpoint is public, so the numbers are a guide for decisions, not proof for billing. The report says so.

- [x] **T601** `lib/analytics-store.ts`: hourly totals, atomic writes, month files. Tests: daylight saving, zone change, restart, failed write.
- [x] **T602** `POST /api/events`: accepts only the types and published ids above, in small batches. Generous limits, since all phones on the mall Wi-Fi can share one address, plus a total cap. The CMS shows how many events were dropped.
- [x] **T603** `lib/track.ts`: the only place in the client that sends events. It never delays the page.
- [x] **T604** `Reports` tab: "Most searched" and "Most visited" as two lists, top QR points, an hour-by-weekday grid, ranges of 7, 30 and 90 days, CSV.

**Accepted when** a scripted day of known events gives exactly those totals; the stored files contain no address, text or identifier; turning the endpoint off changes nothing for visitors.

## 11. Feature 7: temporary closures

**Goal.** When a lift is under maintenance or a corridor is closed, visitors are never sent through it, and staff can set this in under a minute.

**In scope.** Closing and reopening a lift, an escalator or part of a corridor from the CMS; another route where one exists; a clear answer where none exists; a reminder when the closure should have ended.
**Out of scope.** Emergency evacuation, reading a lift's state from its own system, closing by timetable, email or SMS reminders, showing visitors a promised reopening date.

**What the NAID map allows.** Tested on 2026-12-22 with the repository's `findRoute` (scratch script, not committed): 80 room-to-room routes per floor, each with a small area closed in the middle of it.

| Floor | Found another way | No other way | Passed through the closed area |
| --- | --- | --- | --- |
| GF | 55 / 80, median walk 1.67 times longer | 25 | 0 |
| 01 | 60 / 80, median walk 1.58 times longer | 20 | 0 |
| 02 | 0 / 80 | 80 | 0 |

Floor 02 has one path with no loops, and the two lifts are its only link to the building. "No other way" is therefore a normal case at NAID and gets the same care as a new route.

**The two lifts.** The drawings show both cars on all three floors, with their doors:

| Lift | GF source path | 01 source path | 02 source path |
| --- | --- | --- | --- |
| Lift 4 | `0002-path-10443` | `0002-path-10033` | `0002-path-08232` |
| Lift 5 | `0002-path-10475` | `0002-path-10069` | `0002-path-08264` |

GF and 01 already name them Lift 4 and Lift 5. Floor 02 calls both "Lift car", and its plan is turned by a quarter. The product owner settled the match: facing the doors, the right lift stays the right one on every floor (S15). In the drawings that makes Lift 5 the right one and Lift 4 the left one on all three floors, `B03-02-elevator-2` and `B03-02-elevator-1` on 02. The distance between the cars and the small room beside Lift 5 on every floor agree with it.

Tested on 2026-12-22 (scratch script, not committed): a node in front of each lift, linked to the nearest corridor with the strict check on both wall sets. On every floor both nodes reach the same rooms as today's shared node: GF 46 of 53, 01 51 of 51, 02 22 of 22.

**The two escalators.** They serve GF and 01 only, and both drawings show the pair side by side:

| Escalator | Direction (S16) | GF feature | 01 feature | Get on | Get off |
| --- | --- | --- | --- | --- | --- |
| Escalator 2 | Up | `B03-GF-escalator-east` | `B03-01-escalator-east` | GF, south end | 01, north end |
| Escalator 1 | Down | `B03-GF-escalator-west` | `B03-01-escalator-west` | 01, north end | GF, south end |

Which end is low follows the landings already in the map. The drawings carry no arrow or "up" and "down" text, so the direction comes from the product owner. The 3D ride's own lane rule gives the same answer on both floors.

Tested on 2026-12-22 (scratch script, not committed): one node in front of each escalator on each floor, linked to the nearest corridor with the strict check, and each escalator joined as a one-way link. Every node reaches the same rooms as today's node (GF 46 of 53, 01 51 of 51). Over 182 room pairs, 169 had a route up and 169 had a route down, the same pairs that are connected today, and none used the wrong escalator. With only the up escalator present there was no route down by escalator, and the reverse. So the router already respects one-way links; only the code that joins the floors needs to change.

**Behaviour**

1. A closure has a type (lift, escalator or corridor area), a place, a reason in both languages (starts as "Maintenance / صيانة") and an **expected end date**. Close, Reopen and a new date take effect **at once**, without the Publish button: Publish would also send out a colleague's half-finished shop or ad. A closure lasts until staff press Reopen (S13) and never ends by itself.
2. After the expected last day ends, in the venue's time zone, the CMS shows a reminder on every tab until staff reopen it or set a new date.
3. A corridor closure is an area drawn on the floor plan. Every corridor or door edge that touches it is closed. An area keeps working when edges are renamed, or split by a point, which a list of edge ids would not. The CMS highlights the path that will close, and refuses an area that touches no path, because it would look closed and change nothing.
4. Each lift closes on its own, on all floors at once. A route enters and leaves by the same lift (S15), because each lift links only its own landings. With both open, the route takes the one with the shorter walk. With one closed, it takes the other without asking and says so by side, which needs no sign on the wall: "The left lift is closed, use the right one". Floor 02 is unreachable only when **both** are closed.
5. Each escalator is one-way, has its own get-on and get-off point, and closes on its own. The route picks by direction. With several escalators in the same direction, as in a bigger mall, it takes the open one with the shortest walk. If none in that direction is open, the visitor is offered the lift and never the opposite escalator (P9). Two escalators may stand anywhere on the floor: nothing assumes they are a pair.
6. A route avoids closed parts. "Another way, because of maintenance" shows only when the route differs from the one without closures.
7. If a place could be reached without the closures but not with them, it stays on the map and in lists, and its card says "Not available now because of maintenance / غير متاح دلوقتي بسبب صيانة", with the closure's own reason in place of "maintenance" if staff typed another. No route is drawn. Up to **three similar places** are offered, open and reachable now from the same start, on the same floor first and then by shortest walk. Similar means the same facility type if there is one (a men's toilet for a men's toilet, an ATM for an ATM), otherwise the same category among places shown in lists. Fewer are shown if there are fewer, and none means the message alone (S12).
8. A place that had no route even before the closure keeps today's message, so maintenance is not blamed for a gap in the map.
9. The choice shows "Lift" once and "Escalator" once, not one line per lift or escalator. Each stays available while one that serves this direction works. An option with nothing left open is visible, disabled and says why. The choice still opens when one option is left: with both lifts closed, only the escalators remain between GF and 01, and someone who cannot use it must see that before setting off.
10. If a closure is published while someone is following a route through it, the page says so and offers the new route or the three places. It does not change the route silently.
11. Quick buttons, offers and the phone handoff use the same closed graph, so they never point through a closure.
12. Before closing, the CMS lists the places that become unreachable from each screen. It warns strongly if the area covers a screen or a QR point, because every route from there would fail.

**Faster updates.** A closure cannot wait for an idle screen. A page asks `/api/venue` on the first touch after being idle, when a route starts, and every minute while in use. A phone also asks when the visitor returns to the page. The route is not held up for the answer; if it changes the route, rule 10 applies. The answer is empty when nothing changed. Closures apply without reloading the page. Other changes still wait until the screen is idle (4.3).

**Tasks**

- [x] **T801** Closures in the venue file, changed directly in the published part and leaving every other draft untouched. Validation, reopen, expected end, and a test with an unpublished shop edit open at the same time.
- [x] **T802** `packages/routing/src/apply-closures.ts`: pure function that marks edges closed, used by the page and the route worker after points are linked and floors are joined. The router already skips closed edges. Mark the joined lift edge itself: if only one landing is marked, `multi-floor-navigation.ts` drops the pair because the two sides disagree. Tests: an edge crossing the area with no node inside it, a split edge, each lift on each floor pair, both lifts, each escalator, reopening gives back the exact old route.
- [x] **T803** Give points and closures a revision and use it in every prepared or cached route (`route-prep.ts`, `choice-prep.ts`). The route worker fetches the raw floor graphs itself and its messages carry no venue data, so send it the venue data with the revision, keep the graph fingerprint check on the raw graphs, and drop results from an older revision. Without this the check fails and routing falls back to the page, which is slower on phones.
- [x] **T804** Unreachable card with the three similar places (`lib/similar-places.ts`), also in Low reach, by keyboard and spoken.
- [x] **T805** Lift and escalator choice, naming the lift or escalator to use in the steps and speech, a mark on the closed area, lift or escalator on the map, and the message for a route in progress.
- [x] **T806** `Closures` tab: pick a lift or an escalator by name and direction, draw an area, reason, expected end, highlighted path, list of affected places, Reopen, overdue reminder.
- [x] **T807** One-minute check while a page is in use, with the cost measured on a phone and on the server.
- [x] **T808** (first in this feature) Split the shared node. In `/admin`, add one landing per lift on each floor from the source paths above, as `candidate` evidence. Replace `b03LiftPairs` with a general rule: one lift, any number of floors, one link per floor pair, always between landings of the same lift. Remove the old shared landings and, if the new links pass the strict check, the `unverifiedLiftConnector` special case.
- [x] **T809** Keep older published maps working: a snapshot saved with the shared node still routes as one lift until `/admin` publishes again. Update the tests that name the old ids (`published-transition-routing`, `escalator-ride`, `public-navigation-bundle`, `tests/qa/admin_editor_test.py`). Test every room pair between floors: same lift in and out, and the same rooms reachable as before.
- [x] **T810** (with T808) One landing per escalator on each floor, with a new `transitionDirection` (`up` or `down`) in the types, the validator and the landing form in `/admin`. `multi-floor-navigation.ts` joins an escalator as a one-way link, from the lower floor for `up` and from the upper floor for `down`, using the floors' level order. A landing without a direction keeps today's two-way link, so older published maps still work. Remove the old shared landing once the new ones are published.
- [x] **T811** Direction everywhere else. `verticalTransitionOptions` lists only what runs in the visitor's direction (today it lists every link between the two floors). The 3D ride uses the escalator on the route, not the "right side goes up" rule. "Nearest" and "three similar places" measure from the visitor to the place, never back. Tests: up, down, one closed, both closed, and a made-up floor plan with the two escalators at opposite ends.

**Accepted when** each NAID lift and each escalator can be closed and reopened on its own from the CMS; every escalator route goes up on the up escalator and down on the down one, on the map and in the 3D ride; with the up escalator closed, a visitor going up is offered the lift while going down still offers the escalator; with one closed, every floor 02 route uses the other from entry to exit; with both closed, every floor 02 place that had a route before shows the message with up to three reachable places from a GF start; an unpublished shop edit stays unpublished; no route crosses a closed area in a test over all room pairs on GF and 01; a page in use learns of a closure within 1 minute, and a visitor who wakes an idle screen is not sent through one; an overdue closure stays closed and shows the reminder.

## 12. Feature 8: offers

**Goal.** Visitors see which shops have an offer now and get there in one touch. The mall gets something to show shops when it sells screen ads.

**In scope.** An Offers section on screens and phones, offers with dates, a switch per shop.
**Out of scope.** Coupons, prices and payment, shop owners adding their own offers, rules that link offers to ad contracts, notifications.

**Behaviour**

1. "Offers / العروض" is a third tab beside Browse and Navigate. It is hidden while no offer is live.
2. The mall decides which shops may appear, with a switch on each shop (S14). The app has no rule of its own about paying shops. Turning the switch off hides that shop's offers but keeps them. The switch is stored apart from the shop's `Place` record, because creating a record blanks a lab's own name and photo (8.1). Clearing a shop ends its offers and turns its switch off, so the next tenant never shows the previous one's discount.
3. An offer has a shop, a short title and optional details in both languages, an optional picture, a first day, a last day and a place in the order. The mall sets the order.
4. It appears at the start of the first day and disappears after the last day by itself, in the venue's time zone and by the server's clock, because a kiosk's own clock can be wrong.
5. Touching an offer starts the route to that shop at once. For another floor the lift or escalator choice opens first, as it does today. If a closure blocks the shop, the message and three similar places from section 11 show instead.
6. A shop with a live offer carries a small mark in lists and on its card.
7. Offers of `coming-soon`, `vacant` or unavailable blocks do not show, and the CMS says why.
8. At NAID the same section is tried with lab events, by typing the event as the offer's title. The tab's name is a venue setting, so it can read "Events / الفعاليات" there.

**Tasks**

- [ ] **T901** Offers and the per-shop switch in the venue file, plus the tab name in venue settings. The server's time comes from the response's `Date` header, not its body, which would defeat the `ETag`.
- [ ] **T902** `lib/live-offers.ts`: which offers show now. Tests: first and last day, daylight saving, wrong device clock, switch off, blocked shop status, a new tenant in the same block.
- [ ] **T903** Offers tab on screen, phone and Low reach, with pictures loaded only when the tab opens.
- [ ] **T904** Touch to route, through the same path as "Go here", including closures and the lift choice.
- [ ] **T905** `Offers` tab in the CMS: list with live, coming and ended, order, picture, dates, preview.

**Accepted when** an offer appears and disappears on its dates with nobody touching the CMS; one touch gives the same route as "Go here"; with no live offers the section leaves no trace; a shop switched off shows none.

## 13. Order of work

| Phase | Contents | Needs | Done when |
| --- | --- | --- | --- |
| 0. Base | T001 to T007 | | The venue file, page role and updates work; visitors see no change |
| 1. Points | T201 to T207 | 0 | An ATM can be placed and routed to |
| 2. Ad screen | T101 to T108, T411 to T413 | 0 | NAID's screen runs ads and resets |
| 3. Phone and QR | T301 to T311, T421, T422 | 1, and a domain for real codes | A route moves to a phone |
| 4. Shops | T401 to T406 | 0 | A block is renamed from the CMS |
| 5. Quick buttons | T501 to T504 | 1 | All five types work |
| 6. Closures | T801 to T811 | 1, 4, 5 | Each NAID lift and escalator can be closed and reopened on its own |
| 7. Offers | T901 to T905 | 4, 6 | An offer starts a route and ends by itself |
| 8. Analytics | T601 to T604 | 1, 3, 5 | The report matches a scripted day |
| 9. Release | T701 to T705 | all | NAID runs it for real |

Phases 1, 2 and 4 can run side by side after phase 0, but `WayfindingApp.tsx` is touched by phases 1 to 7, so those changes merge one at a time.

**Phase 9 tasks**

- [ ] **T701** Hosting guide for both ways, with a tested move of one venue from one to the other, and an address an outside uptime check can call.
- [ ] **T702** Backup and restore of `.data/`, and going back one release, both tested.
- [ ] **T703** Place NAID's real points, stand at each one and scan its printed code.
- [ ] **T704** Accessibility pass: Arabic, keyboard, screen reader, forced colours, 200 % text, Low reach.
- [ ] **T705** Two-week run at NAID. Compare the report with what staff saw, fix, and record in `docs/QA_REPORT.md`.

Every phase ends with `npm run typecheck`, `npm test`, `npm run validate:data`, `npm run test:data`, the relevant Playwright tests, a new entry in `docs/DECISIONS.md` (from D064) and updates to `docs/DATA_CONTRACTS.md`.

## 14. Risks

| Risk | What we do |
| --- | --- |
| Someone reading the route loses it at 20 s | The last-5-seconds line, any touch gives 20 more, "more time" gives 60, the handoff code takes the route along, and the mall can raise `idleSeconds` |
| The page is heavy for a phone on 3G | Measure first (T301), load only needed floors, flat fallback |
| Printed codes die after a move | Domain name only, permanent ids, a warning before changing the address, hosting proven before printing (T311) |
| A sticker is moved to another wall | On-site check (T703), and staff can move or retire a point |
| A screen freezes and nobody notices | Last-seen in the CMS (T005) |
| One file per venue limits growth | Enough for one venue on one server. Several servers for one venue would need a database, which is not in this version. |
| A closure is forgotten and shops stay unreachable | Expected end date and a reminder on every CMS tab (T806) |
| An escalator direction is recorded the wrong way round | Someone rides each one during the on-site check (T703); the direction is one field in `/admin` |
| A closure cuts off a whole floor | The CMS lists affected places before closing; visitors get the message and three other places |
| Unsuitable or copied ads | The venue approves its own ads; nothing appears without Publish |

## 15. Needed from the product owner or NAID

None of these blocks phases 0 to 2.

1. Real positions of ATMs, exits and the big screen in NAID (before T703).
2. The domain name printed in the codes, and which hosting NAID starts with (before T311).
3. A few real or sample ads (before phase 2 is shown to anyone).
4. The real screen's size, direction and computer (before the 8-hour test in feature 1).
5. Is G-28 Clinic still unavailable? If so, it stops being a destination in phase 4.
6. Should a screen return to Arabic or English after reset? It is English today.
7. The drawings also show Lifts 1, 2 and 3 between GF and 01, which the app does not use. May visitors use them? If so, they become more ways around a closure.

## 16. Later ideas

- Draw blocks automatically from the CAD or SVG plan (S7).
- Category lists for each mall (fashion, food and so on), when the first mall signs.
- Ad scheduling by date and hour, and reports for advertisers (including how often an offer is opened).
- Several staff accounts with different rights.

## 17. Review record

The method follows the EGM skill the product owner chose (`google/elephant-goldfish-model`, used as a method, not installed): open questions one at a time, then a review by readers with no earlier context. Three independent AI reviewers read the first draft on 2026-12-22, one each for product and user experience, fit with the code, and operations and risk. Their main corrections to features 1 to 6 are already in the text above: no server-wide screen role, one venue file, strict links on every floor, shop names that skip the hide rules, polling with or without ads, UTC hours, and the stale lock. A fourth reviewer read features 7 and 8 the same day; the main corrections were closing without Publish, all three lift links, keeping the lift choice open, and offers that end with their shop. The two lifts (S15) and the up and down escalators (S16) came after that review and were checked against the drawings and the routing code only. People still need to review it before building starts.
