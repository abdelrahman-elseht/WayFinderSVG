# Kiosk perf baseline, 3x CPU throttle, real GPU (2026-12-13)

- URL: http://127.0.0.1:3950/
- Build ID: y0HsYfkAUnO_zpsrbcCiF (production, NEXT_DIST_DIR=.next-perf-3x)
- Browser: Chrome 158.0.8127.108 (headed, channel chrome; no SwiftShader args)
- CPU throttle: 3x (Emulation.setCPUThrottlingRate). Runs per arm: 3, interleaved. Cache disabled, localhost, no network throttle.
- Cells: median (min to max, n runs). Units ms unless stated.

## S1 same-floor GF playback (1920x1080 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (1920x1080 DPR 1)

not measured

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

not measured

## S7 same-floor speculative Go here (1920x1080)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| select_longtask_count | 0 (0 to 0, n=3) |
| select_longtask_max_ms | 0 (0 to 0, n=3) |
| tap_to_route_visible_ms | 180 (175 to 205, n=3) |
| cold_map_ready_ms (context) | 1533 (1484 to 1566, n=3) |

## S8 cross-floor speculative Go here (1920x1080)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| choice_to_route_visible_ms | 200 (198 to 200, n=3) |
| dialog_longtask_count | 0 (0 to 0, n=3) |
| dialog_longtask_max_ms | 0 (0 to 0, n=3) |
| go_to_dialog_ms | 98 (92 to 100, n=3) |
| select_longtask_count | 0 (0 to 0, n=3) |
| select_longtask_max_ms | 0 (0 to 0, n=3) |
| tap_to_route_visible_ms | 296 (293 to 300, n=3) |
| cold_map_ready_ms (context) | 1570 (1548 to 5118, n=3) |

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

