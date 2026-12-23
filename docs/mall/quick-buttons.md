# Quick buttons and demo places

Phase 5 of `specs/004-mall-kiosk-features` (feature 5, T501 to T504). Decision D093.

## What the visitor gets

Five buttons at the bottom of the map: Toilets, Prayer room, ATM, Security / Information, Exit. One touch draws the route to the nearest one.

- Toilets ask Men or Women; Security / Information asks which. With only one of the two published there is no question.
- A button with nothing published is hidden. The ATM button appears once staff place an ATM.
- Nearest (D168): the floor on the screen first. When it has none to reach, the bar asks first: one button (go to the nearest), or two (nearest to you, nearest to that floor) and a close button. Exits are never asked about: the start's floor first, else the shortest walk. Across floors the usual lift or escalator choice opens.
- With "Verified accessible routes only", nothing qualifies today, so the route panel says why.
- While an offer is live, a big screen shows an Offers button first in the row ([offers.md](offers.md)).
- Where: in the bottom row on wide screens, on the first sheet of the phone page (`phone-qr.md`), beside the section buttons in Low reach. Hidden while a route is playing; on phones hidden while a route is open.

## Where the places come from

| Source | How staff change it |
| --- | --- |
| A block with a type (`roomTags`, seeded for B03 in `lib/venue/defaults.ts`) | CMS, Shops tab, choose the block, "Quick button leads here", Publish |
| A point with a type | CMS, Points tab, then Publish |

A blocked room (coming soon, vacant, unavailable) is left out.

## How it was built

| File | Role |
| --- | --- |
| `apps/web/lib/quick-places.ts` | The five buttons and their candidates |
| `apps/web/lib/nearest-place.ts` | Routes every candidate on the same graph and options as "Go here" and picks the shortest |
| `apps/web/components/quick/` | The buttons, the two-choice question, styles |
| `apps/web/components/WayfindingApp.tsx` (`goToNearest`) | Loads the floors needed, picks, then calls the same `goToRoom` as "Go here". A press is dropped if the visitor does something else while a floor loads |
| `tests/unit/nearest-place.test.ts` | Nearest rules on the real B03 floors, and the demo data |

## Demo places

**Made-up positions, for looking at the app only.** Every record is named `DEMO`, and none of it is part of the default data: it exists only after you run the command.

```
npm run demo:seed     # writes the demo data into the venue file
npm run demo:remove   # puts the venue file back as it was before the seed
```

The seed adds: ATMs (GF, 01), a second exit (GF), an information desk (02), two QR spots, a screen position `demo`, four sample shops (one "coming soon") with invented logos, a logo on the Lounge, two picture ads and seven offers ([offers.md](offers.md)). Then:

- `/?screen=demo` is the demo screen: it starts at the demo screen point, and shows the ads after 20 s with no input.
- `/` shows the same places as a visitor page, without the ads.
- A running server picks the data up by itself; reload the page.

Care:

- The pictures are drawn at seed time (nothing binary is committed) into the media folder. They stay there after `demo:remove`; nothing shows them.
- A real shop on one of the four demo blocks (G-24, G-46, G-47, F-55) is covered by the demo shop until `demo:remove`.
- `demo:remove` restores the file from before the first seed, so **anything saved in the CMS while the demo was on is lost with it**. Do not use it on a venue that is being edited.
- The same environment variables as the server are honoured: `WAYFINDING_VENUE_STORE`, `WAYFINDING_MEDIA_STORE`. Without them both are under `.data/` in the repository folder.

## Checked

Chrome for Testing with software rendering at 1920x1080, 1080x1920, 3840x2160 and 390x844, English and Arabic, Low reach, keyboard. Not checked: the real kiosk, a real phone or touch screen, a screen reader, spoken audio.
