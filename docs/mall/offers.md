# Offers

Phase 7 of [the spec](../../specs/004-mall-kiosk-features/spec-plan.md) (feature 8, section 12, T901 to T905). Decisions D110 to D112. Open points: [KNOWN_ISSUES](../KNOWN_ISSUES.md) "Offers".

## What staff do

CMS, **Offers** tab, then Publish.

1. "Add an offer for": choose the shop, or a lab at NAID (an event is typed as the offer's title).
2. Turn on "This shop may show offers". The mall decides; the app has no rule about paying shops. The same switch is in the Shops tab.
3. Type a title in one or both languages, details and a picture if wanted, the first day and the last day (both shown).
4. Move up or down sets the visitors' order, within Now, Coming or Ended. A preview shows both languages.

An offer that will not show says why beside it: switch off, shop "Coming soon", vacant, or marked unavailable on the drawing. Switching a shop off hides its offers and keeps them. Clearing a shop deletes its offers and turns the switch off.

The section's name is in Venue settings ("Name of the offers tab"), so NAID can say "Events / الفعاليات".

## What visitors see

| Where | What |
| --- | --- |
| Screen, bottom row | A button before Toilets. It opens the directory on the offers at once (D112). Hidden while a route plays, like the rest of that row |
| Screen, room directory | A third tab beside Browse and Navigate |
| Low reach | A section beside Rooms, in the row that also holds the quick buttons, so there is no second button |
| Phone | A button under "Where to?", which opens the list in the sheet |
| Lists, keyboard search, the shop's card | A small mark with the section's name |

One touch on an offer is "Go here" for its shop: the same route, the lift or escalator choice on another floor, or the maintenance message with similar places. With no live offer, none of this exists.

An offer starts at the first minute of its first day and ends after its last day, in the venue's time zone, with nobody touching anything. A published change reaches a screen like any other (within 5 minutes, when idle). A phone gets it on the next load.

## How it was built

| File (under `apps/web/`) | Role |
| --- | --- |
| `lib/live-offers.ts` | Which offers show, and why one does not. The page, the marks and the CMS all ask it |
| `components/venue/useVenueDay.ts` | The day in the venue by the server's clock |
| `lib/venue-updates.ts`, `VenueProvider.tsx`, `AppPage.tsx` | Bring the server's time: with the page, then from the `Date` header of each `/api/venue` answer |
| `lib/venue/public.ts` | Offers of a shop that is switched off never leave the server |
| `components/offers/OfferList.tsx`, `OfferMark.tsx`, `offers.css` | The list (screen, Low reach, phone, CMS preview) and the mark |
| `components/WayfindingApp.tsx` (`goToOffer`) | Calls the same `goToRoom` as "Go here" |
| `components/quick/QuickPlaces.tsx` (`offers`) | The button in the bottom row |
| `components/admin/venue/tabs/OffersTab.tsx`, `../offers/` | The CMS tab, its pure edits, the switch |
| `lib/venue/offers.ts`, `room-tags.ts` | Rules of the records (made in phase 0) |

Pictures use the room photo slot (about 30 KB each). The list is mounted only while it is open, so a visitor who never opens it downloads none.

## Try it

`npm run demo:seed`, then:

- `/?screen=demo`, press **Offers** in the bottom row: three demo offers. "Free screen protector" is on another floor.
- `/cms?tab=offers`: seven, with one coming, one ended, one on a shop that is not open yet and one on a shop that is not allowed.

`npm run demo:remove` takes them out. Everything is named DEMO. The days count from the day of the seed.

## Tests

- `tests/unit/live-offers.test.ts`: days, midnight, summer time, switch, shop status, the clock from the header, order, the demo data.
- `tests/integration/offers-visitor.test.tsx`: same route as "Go here", another floor, closures, Low reach, marks, no trace, the end of a day with a device clock years off.
- `tests/integration/cms-offers-tab.test.tsx`: the tab, and the switch in the Shops tab.
- `tests/e2e/offers.qa.spec.ts`: Chrome, screen, the bottom row at six screen sizes in both languages, Low reach, phone in Arabic, CMS, switching a shop off. How to run: its header.
