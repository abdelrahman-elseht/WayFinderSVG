# Private drawings

Client drawings, and what was extracted from them, are not in this repository (D179, plan task U006). They are kept in a private folder outside it.

## What is private and what stays here

| Private | Stays in the repository | Why it stays |
| --- | --- | --- |
| Original PDF files; the packs `B03_Ground_Floor/`, `B03_First_Floor/`, `B03_Second_Floor/` | | |
| `maps/B03/<floor>/`: all lines and texts of each sheet (`source/`), room schedule, alignment, manifest, pictures (`inspection/`) | `maps/B03/<floor>/master.svg` and its copy in `apps/web/public/` | The floor lines without title block, dimensions, notes or hatching. The build makes the visitors' picture from it, and `/admin` and `/cms` show it. Anyone who knows its address can open it, and it still has CAD layer names: plan task U101 (Q11) limits that. |
| | `maps/B03/<floor>/evidence-index.json` | How many lines and texts each sheet has, no content. The paths editor lists its evidence references from it. |
| `data/buildings/B03/<floor>.semantic-review.png` | The other files of `data/buildings/B03/` | Rooms, doors, walls and paths: this is the map itself. |
| Test pictures and recordings that show a drawing (`artifacts/`) | Screenshots of the app | |

The private folder has the same names inside as the repository, and a `SHA256SUMS` file. For B03 it is `naid-b03.zip` in the project's private files (`private-drawings/`).

## Using the drawings

Only needed to rebuild a floor from its drawing (`npm run ingest`, `semantic`, `review:maps`, `pipeline`) and for the source checks in `tests/qa/`. The app, `npm run build` and `npm test` do not need them.

1. Unpack the private folder outside this repository and check it: `sha256sum -c SHA256SUMS`.
2. Set `WAYFINDING_DRAWINGS_DIR` to it, for example `$env:WAYFINDING_DRAWINGS_DIR = 'D:\private\naid-b03'`.
3. Run the command. Extracted files are written to the private folder; only `master.svg`, `evidence-index.json` and the map data come back here.

Without the variable these commands stop and say so. A folder inside the repository is refused.

In `/admin`, floor 01: "Check the change" after moving a corridor line used to rebuild the paths from the drawing. Without the drawings it shows the edited paths as they are, which is what Save has always published. With `WAYFINDING_DRAWINGS_DIR` set it rebuilds as before.

## Before delivering a copy

The git history of this repository still holds the drawings, so deliver a copy without history:

```sh
git clone --depth 1 --single-branch --branch <branch> https://github.com/abdelrahman-elseht/WayFinderSVG.git
cd WayFinderSVG
npm ci
npm run build
npm run check:drawings
```

`check:drawings` must say PASSED. It looks at every file of the folder, the built app included, inside zip files, and in the git history that came along. It does not look in `node_modules`, and it cannot recognise a new screenshot or crop of a drawing, so look at new pictures yourself. On a developer's clone, add `-- --no-history`.

After adding drawings to the private folder, run `node scripts/release/make-fingerprints.mjs <private folder>`: the check then also knows exact copies of the new files.
