# Baseline of B03 (U001)

A record of how B03 behaves before the automatic-map work, to compare later changes with. Keep the output **outside this repository**: it describes the client's building.

| Command | Writes |
| --- | --- |
| `node scripts/baseline/routes.mjs <folder>` | `places.csv`, `routes.csv` (every ordered pair of public places, per lift or escalator way), `summary.json` |
| `node scripts/baseline/tests.mjs <folder>` | `tests-failed.txt`, `tests-summary.json` (and Vitest's own report) |
| `node scripts/baseline/screens.mjs <folder>` | a picture of each floor on kiosk, wide and phone sizes. **Never run yet** (see the file's first lines) |

Needs Node 22.15 or later and `npm ci`. The tests also need Python with both requirements files (`PYTHON_EXECUTABLE`).

To check the record itself, run a command twice into two folders: `places.csv`, `routes.csv`, `summary.json` and `tests-failed.txt` must be identical.

## Columns of `routes.csv`

- `way`: `same-floor`, `elevator`, `escalator`, or `none` when nothing joins the two floors.
- `status`, `accessibleStatus`: the route search's answer, normal and with "accessible only".
- `routeLength`: along the map paths. `drawnLength`: along the line the visitor sees. Both in drawing units of each floor.
- `bends`: corners of 20 degrees or more in the drawn line, after wiggles under 5 units are removed. `spokenTurns`: left and right turns in the written instructions.
- `wallContacts`: wall segments the drawn line crosses or touches. `offWalkable`: floor parts of the line that leave the walkable area.

The routes come from the app's own loading, search and line-drawing code, with what is committed: no venue file, so no points, shops or closures. A `.data/` folder on the computer changes the result; `summary.json` lists the files it found there.
