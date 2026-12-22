# The floor of the map

Asked for by Sara on 2026-12-22: take the 2D drawing off the map and put a floor like the one in her picture (a mall map: plain grey floor, clear building edge, grass and trees outside). Decision D140.

## What visitors see

| Part | Looks like | Where it comes from |
| --- | --- | --- |
| Floor | One plain light grey slab with a dark edge | Building outline, from the drawing |
| Open void (01) | A hole with inner walls and a dark bottom | `01.void.json`, and a second one, see "Assumed" |
| Closed area | A darker grey patch | A walled area that has no block and no route: ducts, unnamed rooms, the GF skylight |
| Outer door (GF) | The dark edge opens, and paving leads out | Door symbols of the drawing |
| Paving, grass, trees (GF) | Beige, green, 45 small trees | **Drawn for looks.** The drawings have no landscape |

Phones get no trees. High contrast and forced colours: white floor, dark edges, no garden. Dark, yellow and colour-vision modes have their own colours.

The drawing is still used in `/admin`, the CMS maps, the picture on a room's card without a photo, and the flat map of a browser without WebGL.

## How it is made

1. `scripts/integration/ground_surfaces.py` reads `master.svg`, the rooms and the graph, and writes `data/buildings/B03/<floor>.ground.json` (GF 7 KB, 01 3 KB, 02 1 KB). It changes no drawing or routing data. It stops if a walkable area would have no floor under it.
   - Outline: all drawing lines except doors and sun-screen fins, gaps under 28 units closed, holes filled.
   - Closed areas: what is left between the walls after taking away blocks and walkable areas, at least 30 units wide.
2. `map-render/groundModel.ts` turns it into one list of triangles. Each corner knows its kind of surface; `paintGround` writes the theme's colours.
3. `map-render/Ground.tsx` mounts it. The data ships with the map's code, so nothing is downloaded and the floor is there in the first frame.

Commands (needs `shapely`, `scripts/semantic-map/requirements.txt`; about 10 seconds):

    python scripts/integration/ground_surfaces.py             write the files
    python scripts/integration/ground_surfaces.py --check     are they up to date?
    python scripts/integration/ground_surfaces.py --preview <folder>   pictures over the drawing

Colours: `floor*`, `paving`, `grass`, `tree*` in `components/palette.ts` and `a11y/colour-modes.ts`. To drop the garden: remove `'outside': True` from GF in the script and run it.

Tests: `tests/unit/ground.test.ts` (floor under every route path, none across a void or closed area, contrast in every theme, size of the mesh, drawing unchanged).

## Assumed, not in the drawings

- Grass, paving outside the doors and trees: position, width and shape.
- GF skylight (G-26): shown as closed, because the routing data leaves it out. No line separates it from corridor 2; the edge is where the walkable area ends.
- Thickness of the slab. 01 and 02 are thicker so that they read as upper floors. The garden is not repeated under them.
- 02: only the part inside the drawing's own clip outline is floor. The lines west and east of it are roofs of the floors below.

## Confirmed

- 01, the space beside the Library F-31, over the GF skylight, is open to the floor below (Sara, 2026-12-22). The drawing shows three walls and a line on the corridor side, and does not write "void".

## Measured (2026-12-22)

Production builds of `15f9f7f` and this branch, Chrome 159 with software rendering on 4 CPUs, CPU slowed 4 times, median of 5 loads; phone also on a 10 Mbit/s line.

| | Before | After |
| --- | --- | --- |
| Downloaded until 3.5 s after the map shows | 969 KB | 873 KB |
| Of it, drawings of three floors | 102 KB | 0 |
| Map shown, 1920x1080 | 2.08 s | 1.92 s |
| Map shown, phone 390x844 | 2.27 s | 2.06 s |
| Frame while panning, 1920x1080 | 117 ms | 100 ms |
| Frame while panning, phone | 50 ms | 33 ms |
| Draw calls per frame | 10.8 | 10.8 |

Frame times come in steps of 16.7 ms and use no graphics card: they compare the two versions, and are not what a kiosk shows. The video memory of three 2048x1024 textures is freed too.

Together with the roof logos (demo data, 1920x1080, 1.6 Mbit/s with 150 ms delay, CPU slowed 4 times, 4 loads each by turns): the map showed after 5.1 to 5.2 s, before both 5.5 to 5.8 s. The first load of a fresh server is left out (8.9 s, before 9.2 s).
