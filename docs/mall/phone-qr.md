# Phones and QR codes

Feature 3 and part 8.3 of [the spec](../../specs/004-mall-kiosk-features/spec-plan.md) (T301 to T311, T421, T422). Decisions: D100 to D102. Open points: [KNOWN_ISSUES](../KNOWN_ISSUES.md) "Phones and QR codes".

## What a visitor sees

| Address | Where it comes from | What opens |
| --- | --- | --- |
| `/r?f=&t=&v=&a=&l=` | The code beside a route on a big screen | The same route, on the phone, one step at a time |
| `/q/<pointId>` | A printed sticker | The map with "You are here", in the phone's language |

- `f` start and `t` destination (room id or `point:<id>`), `v` lift or escalator, `a=1` accessible only, `l` language. Nothing is stored on the server.
- **`/q/<pointId>` is printed: never change its shape.**
- An unknown, retired or altered id is dropped. The map opens with a short notice, never an error page.

## How it was built

1. **Addresses.** `lib/route-link.ts` writes and reads them. `lib/phone-entry.ts` looks every id up in the published lists and says where the page opens.
2. **One page component.** `components/AppPage.tsx` (moved out of `app/page.tsx`) loads the published data. `/`, `/r` and `/q/[id]` all use it; the last two pass an `entry`. A route also preloads the paths of both its floors.
3. **Phone layout.** `usePhoneLayout()` is true for a visitor page in a phone-sized window, never for a big screen. It sets `data-phone` on the app; all rules in `components/phone/phone.css` hang on that. `PhoneSheet.tsx` is the bottom sheet: start, search, a place's card, or the current step. The map gets the rest of the height, so nothing covers it.
4. **Steps.** The route is calculated by the code the screen uses, so the steps match. On a phone it starts paused, and Next and Back use the existing "go to step". `phoneStep` is the phone's own counter, because two turns close together share one moment of the playback. The map frames the piece from the step before to the step after (`phone-leg.ts`); the walked part is grey.
5. **Second scan.** `lib/saved-route.ts` keeps the destination in `localStorage` for 2 hours. It goes when the visitor arrives, ends the route or presses "Forget this route".
6. **Codes.** `lib/qr.ts` is the only file that uses `qrcode-generator` (MIT, no dependencies). Codes are made on the machine; no outside service is called. Black on white in every colour mode.
7. **Big screen.** `components/qr/HandoffCode.tsx` shows beside a ready route and in the Route section of Low reach. It needs `publicBaseUrl`.
8. **Printing.** `components/admin/venue/PointCode.tsx` in the Points tab: preview, SVG, A4, A6. `app/cms/print` makes the sheet on the server from what is published. `lib/print-code.ts` blocks it without a public address, for an unpublished point, or while the point has unpublished changes. Venue settings warns how many codes a new address would stop.
9. **Phone ad.** `PhoneAd.tsx`: one still picture, only with "Show a small ad on phones" on, never beside a route, search or card. Not loaded when the browser asks to save data.
10. **No WebGL.** `components/FlatMap.tsx` draws the floor flat with the route, the position and the same steps. It also replaces the plain picture a big screen without WebGL had.

## Speed

Chrome 159, 390 x 844, 1.6 Mbps, 150 ms, 4x slower CPU, software rendering, one or two runs each. Not a real phone.

| | Before (`/`) | `/` | `/q/…` | `/r` between floors | Target |
| --- | --- | --- | --- | --- | --- |
| First paint | 0.7 to 1.0 s | 0.8 s | 0.9 s | 0.8 s | 3 s |
| Map ready | 5.1 to 5.6 s | 5.4 s | 5.6 s | 6.6 s | 5 s, **missed** |
| Steps shown | - | - | - | 5.0 s | 7 s |
| Second visit, map ready | 2.5 to 2.7 s | 2.7 s | 2.5 s | 3.9 s | 2 s, **missed** |
| Downloaded in all | 949 to 1017 KB | 669 KB | 667 KB | 823 KB | - |

Left out on phones: the other floors until they are needed, the sofas, the kiosk model, Low reach. The big screen's start page is the same picture, pixel for pixel, with 7 KB more code.

## Try it

A page on `localhost` is a big screen. For a phone page on the same computer use another name, for example `http://phone.localhost:3000/q/<pointId>`. The codes hold the public address, so set one in Venue settings (any `https://` name will do for a look).

## Tests

- `tests/unit/route-link.test.ts`, `tests/unit/phone-qr.test.ts`.
- `tests/e2e/phone-qr.qa.spec.ts`: needs its own server with throw-away stores, because it publishes. Its header says how.
- Checked by hand: an independent decoder (OpenCV) read the code from screenshots of the screen and of both sheets.
