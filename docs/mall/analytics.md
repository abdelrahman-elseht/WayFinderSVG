# Usage counts and reports (feature 6, T601 to T604)

What the mall learns: what people search for, where they ask to go, when the building is busy, and which quick buttons are used and (once built) which QR codes.

## Flow

```
page (lib/track.ts) -> POST /api/events -> lib/analytics-store.ts -> .data/analytics/YYYY-MM.json
CMS Reports tab <- GET /api/admin/reports <- lib/analytics-report.ts <- the month files
```

## What is counted

| Type | When | Item | Wired |
| --- | --- | --- | --- |
| `session` | First input on a screen after it opened or was reset; a phone at most once in 2 hours | none | yes |
| `place-from-search` | A result is opened after typing (list, Low reach list, keyboard search) | room or point id | yes |
| `route-start` | A route to a new destination is on the map | room or point id | yes |
| `qr-scan` | A `/q/<id>` page opened | point id | no, needs phase 3 |
| `handoff` | An `/r` page opened | destination id | no, needs phase 3 |
| `facility` | A quick button leads somewhere: once per press, at the choice of type for the buttons that ask | facility type | yes |

To wire `qr-scan` and `handoff`, call `track(type, item)` from `lib/track.ts`. The endpoint, the store and the report already accept them. `track()` sends a point by its published id, not by the `point:` id the page uses.

## Privacy

A count is UTC hour, type, item and source (`screen` or `phone`). No address, device id, cookie, typed text or per-person row is read or stored. A phone remembers the time of its last visit in its own `localStorage`; it is never sent.

## File

```json
{ "schemaVersion": 1, "hours": { "2026-12-22T06": { "route-start|B03-GF-G-28|screen": 3 } }, "dropped": 0 }
```

One file per UTC month. Written once a minute and when the server stops (a temporary file, synced, renamed over the old one). A crash can lose up to a minute. A failed write keeps the counts and retries. A file that cannot be parsed is renamed to `*.damaged-<time>` and never written over. Files are not deleted by the app.

## Limits of the public endpoint

At most 20 events in a request and 4 KB; 600 events a minute and 10,000 an hour for everyone together (all phones on a mall Wi-Fi can share one address). Only `application/json`, so another website cannot post through a visitor's browser. Unknown ids and events over a limit are counted as `dropped`, which the Reports tab shows. Numbers are a guide, not proof for billing.

## Report

`GET /api/admin/reports?days=7|30|90` (staff sign-in), `&format=csv` for the file. Days and hours are read in the venue's time zone (`settings.timeZone`), so a corrected zone re-reads old counts properly. A zone with a half-hour offset puts a UTC hour under the local hour it starts in. Names are the current ones: a shop on a block replaces the room name.

## Settings

| Variable | Default | Use |
| --- | --- | --- |
| `WAYFINDING_ANALYTICS_STORE` | `.data/analytics` | Folder of the month files. Back it up with `.data/`. |
| `WAYFINDING_ANALYTICS` | on | `off` stops counting; visitors see no difference. |

## DEMO numbers

```
npm run demo:analytics
WAYFINDING_ANALYTICS_STORE=.data/analytics-demo npm start
```

The script writes 90 days of made-up counts into `.data/analytics-demo`, marks each file `demo: true` (the tab and the CSV then say DEMO) and refuses a folder with real counts. It runs only by hand. On Windows set the variable with `set` before `npm start`. Start the server without it to get the real counts back.

## Checks

`tests/unit/analytics.test.ts` (a scripted day, time zones, restart, failed write, limits, CSV, DEMO script), `tests/integration/usage-tracking.test.tsx`, `tests/integration/usage-places.test.tsx` (the whole app: points and quick buttons).
