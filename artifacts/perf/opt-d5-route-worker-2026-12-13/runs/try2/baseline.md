# Kiosk perf baseline, 3x CPU throttle, real GPU (2026-12-13)

- URL: http://127.0.0.1:3945/
- Build ID: YIFlr40ng7b7Hl_diX29n (production, NEXT_DIST_DIR=.next-perf-3x)
- Browser: Chrome 158.0.8127.108 (headed, channel chrome; no SwiftShader args)
- CPU throttle: 3x (Emulation.setCPUThrottlingRate). Runs per arm: 5, interleaved. Cache disabled, localhost, no network throttle.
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
| select_longtask_count | 3 (3 to 3, n=5) |
| select_longtask_max_ms | 151 (145 to 156, n=5) |
| tap_to_route_visible_ms | 226 (186 to 231, n=5) |
| cold_map_ready_ms (context) | 1466 (1387 to 1495, n=5) |

## S8 cross-floor speculative Go here (1920x1080)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| choice_to_route_visible_ms | 308 (273 to 324, n=5) |
| go_to_dialog_ms | 155 (122 to 157, n=5) |
| select_longtask_count | 2 (1 to 2, n=5) |
| select_longtask_max_ms | 113 (75 to 155, n=5) |
| tap_to_route_visible_ms | 464 (396 to 481, n=5) |
| cold_map_ready_ms (context) | 1517 (1453 to 1582, n=5) |

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

