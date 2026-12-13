# Zoom options: raster size vs zoom cap vs SVG (GF unless stated)

Read-only measurement. Nothing in the repo was changed. Scratch outputs are in this folder only.
Setup: headless Chromium 153.0.8010.12, CPU throttle 6x (CDP), median of 5 fresh pages.
Encoder: same helpers and settings as `scripts/integration/map-raster.mjs` (speed 6, colour quality 60, alpha quality searched to 35840 bytes).
Reproduction check: GF 2048 re-encodes to exactly 34,939 bytes at alpha quality 35, the shipped file.

## Table

| Option | Bytes | Decode ms at 6x (median of 5) | GPU texture MB, w*h*4 (with mips) | Max px per raster px: at Z=160 cap / at 1080p button max (est.) / at 4K button max (est.), dpr 1 | Notes |
|---|---|---|---|---|---|
| A. 2048 AVIF, shipped (q35) | 34,939 (01: 35,560) | 73.2 (01: 74.7) | 8.0 (10.7) | 2.40 / 1.96 / 4.43 | Measured crop shows softness and ringing at 2.4 px per texel. Decode excludes fetch; the earlier bench (120.8 ms) included it. |
| A. 3072 AVIF at 35 KB budget | 34,329 at alpha q16 | 146.6 (01: 142.9) | 18.0 (24.0) | 1.60 / 1.31 / 2.95 | Fits the budget only by dropping alpha quality from 35 to 16. |
| A. 3072 AVIF at shipped quality (GF q35; 01 q37) | 62,031 (01: 64,024) | not timed | 18.0 (24.0) | same as above | Over the 35 KB budget. Decode time not measured. |
| A. 4096 AVIF at 35 KB budget | 34,605 at alpha q10 | 240.4 (01: 229.1) | 32.0 (42.7) | 1.20 / 0.98 / 2.21 | Fits only at alpha q10; visible blockiness in the crop. |
| A. 4096 AVIF at shipped quality (GF q35; 01 q37) | 84,107 (01: 85,436) | not timed | 32.0 (42.7) | same as above | Over budget by about 2.3x. |
| B. Zoom cap, wheel/pinch (OrbitControls maxZoom=160) | Z = 160 CSS px per world unit | n/a | n/a | 2048: 2.40; 3072: 1.60; 4096: 1.20 | Equals the hard dolly clamp in FloorMap.tsx. |
| B. Zoom buttons (zoom prop max 3 x fit scale) | 1080p est. Z=131; 4K est. Z=295 | n/a | n/a | 2048 at 131: 1.96; at 295: 4.43 | Not clamped by maxZoom. A short route frame (4 world units) gives Z up to about 641 (est.), ratio 9.6 for 2048. |
| B. Largest Z with <= 1 px per texel, dpr 1 (dpr 1.25 in brackets) | 2048: Z <= 66.7 (53.3); 3072: Z <= 100.0 (80.0); 4096: Z <= 133.3 (106.7) | n/a | n/a | n/a | Limit scales with texture width. |
| C. SVG `master.display.svg` drawn to canvas at max-zoom size, GF 4960x2480 | file: 1,016,506 (01: 669,217; 02: 619,999) | 2001.8 total (parse 589.6 + raster 1411.2) | 46.9 (62.6) | 0.99 at Z=160 (1:1 by construction); 1.83 at Z=295 | Main thread: 2 long tasks, 1987 ms total, median. Canvas size grows with Z, so cost grows with zoom. 01 canvas 4656x2328: 1521 ms. |

Long-task totals (median, main thread, GF unless noted): AVIF 2048 54 ms; 3072 116 ms; 4096 202 ms (01: 54, 114, 195 ms). SVG 1987 ms (01: 1511 ms).

## Zoom math (B)

- Camera: orthographic, offset (5,30,22), so the plan is viewed obliquely. SCALE = 100 drawing units per world unit. The GF plane is 31 x 15.5 world units, and its 2:1 aspect matches the texture, so texels are square.
- Screen px per texel per unit of Z: 0.0150 along u and 0.0123 along v. The larger value gives the ratio.
- Device px per raster px = ratio x dpr. The Canvas uses dpr=[1, 1.25], so the buffer is at most 1.25x CSS px.
- Canvas size for the button estimate: 1080p canvas assumed 1526 x 855 CSS px and 4K canvas 3446 x 1935 (from the globals.css insets and the 350 px directory panel). This is an estimate, not measured in the running app.
- Button fit scale: base = min(canvas_w / 35.03, canvas_h / 19.53) without a route. The button cap is 3 x base.

## Crops

- Files: `crops/zoom-comparison-160.png` (budget-fit AVIFs, the main comparison) and `crops/zoom-comparison-160-same-quality.png` (3072 and 4096 at shipped q35, so resolution is the only variable).
- Single crops: `crops/avif-2048.png`, `crops/avif-3072.png`, `crops/avif-4096.png`, `crops/avif-*-q35.png`, `crops/svg-canvas-4960.png`, `crops/svg-vector-reference.png`.
- Window: 480 x 270 device px at Z=160 (the wheel cap), centred on the centroid of room G-03 "Corridor 2".
- Method: each screen pixel maps to plan coordinates with the app's camera (`scripts/crops.py`). The raster is sampled bilinearly with GL pixel-centre convention (LinearFilter magnification), then composited on the map background (#f6f7f2). This is a numpy simulation of the GPU, not a GPU render.
- The SVG vector reference is Chromium drawing the SVG straight into the screen transform, with no texture.
- Alignment check: all panels show the same walls at the same positions, so the texture orientation matches the drawing.

## Caveats

- Decode times are native decoder work measured in headless Chromium. The 6x CPU throttle is applied, but it may not slow the native AVIF decode. Not tested at 1x.
- GPU texture MB is arithmetic (w x h x 4, plus one-third for mips). Not measured on a GPU or the kiosk hardware.
- Pixel ratios at the button max use estimated canvas sizes (see above).
- Budget-fit 3072 and 4096 files trade alpha quality (16 and 10) for size, so their crops also show quality loss, not only resolution gain.
- Option C uses `master.display.svg` (same ink as the AVIF source). The runtime SVG fallback loads `master.svg` (963,234 bytes for GF), of similar complexity; not separately timed.
- Not measured: 3072/4096 decode at shipped q35 bytes; 02 raster variants (02 SVG size only).

## Files

- Scripts: `scripts/encode-sizes.mjs`, `scripts/encode-same-quality.mjs`, `scripts/decode-bench.mjs`, `scripts/crops.py` (`--params`, `--same-quality`), `scripts/crops-render.mjs`, `scripts/zoom-limits.py`.
- Raw JSON: `raw/encode-sizes.json`, `raw/encode-same-quality.json`, `raw/decode-bench.json`, `raw/zoom-limits.json`, `raw/crop-params.json`.
- AVIFs: `avif/GF-2048` is the shipped file, reproduced; `avif/*-3072.avif`, `*-4096.avif` (budget-fit); `avif/GF-*-q35.avif` (shipped alpha quality); `avif/01-*.avif`.
