# Kiosk perf baseline, 3x CPU throttle, real GPU (2026-12-13)

- URL: http://127.0.0.1:3948/
- Build ID: lwAuOogs0Vq-p3q3NfhWf (production, NEXT_DIST_DIR=.next-perf-3x)
- Browser: Chrome persistent-profile (headed, channel chrome; no SwiftShader args)
- CPU throttle: 3x (Emulation.setCPUThrottlingRate). Runs per arm: 6, interleaved. Cache disabled, localhost, no network throttle.
- Cells: median (min to max, n runs). Units ms unless stated.

## S1 same-floor GF playback (1920x1080 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (1920x1080 DPR 1)

not measured

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

not measured

## S7 same-floor speculative Go here (1920x1080)

not measured

## S8 cross-floor speculative Go here (1920x1080)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"}

| Metric | median (range, n) |
|---|---|
| choice_to_route_visible_ms | 221.5 (208 to 231, n=6) |
| dialog_longtask_count | 0 (0 to 0, n=6) |
| dialog_longtask_max_ms | 0 (0 to 0, n=6) |
| go_to_dialog_ms | 111.5 (103 to 117, n=6) |
| select_longtask_count | 1 (1 to 1, n=6) |
| select_longtask_max_ms | 60 (56 to 65, n=6) |
| tap_to_route_visible_ms | 333 (311 to 348, n=6) |
| cold_map_ready_ms (context) | 1014.5 (956 to 1039, n=6) |

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

