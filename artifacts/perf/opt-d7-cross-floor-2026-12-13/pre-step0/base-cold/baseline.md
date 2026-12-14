# Kiosk perf baseline, 3x CPU throttle, real GPU (2026-12-13)

- URL: http://127.0.0.1:3948/
- Build ID: V1J69QPZg_I6cw50VwLG3 (production, NEXT_DIST_DIR=.next-perf-3x)
- Browser: Chrome 158.0.8127.108 (headed, channel chrome; no SwiftShader args)
- CPU throttle: 3x (Emulation.setCPUThrottlingRate). Runs per arm: 5, interleaved. Cache disabled, localhost, no network throttle.
- Cells: median (min to max, n runs). Units ms unless stated.

## S1 same-floor GF playback (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"} ; 

| Metric | median (range, n) |
|---|---|
| cpu_bins | 6 (6 to 6, n=3) |
| fps_avg | 59.1 (58.9 to 59.1, n=3) |
| frames | 116 (116 to 116, n=3) |
| frames_over_50ms | 0 (0 to 1, n=3) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=3) |
| interval_p95_ms | 18.8 (18.6 to 21.6, n=3) |
| longtask_count | 0 (0 to 0, n=3) |
| longtask_max_ms | 0 (0 to 0, n=3) |
| longtask_sum_ms | 0 (0 to 0, n=3) |
| pct_frames_over_33ms | 0.9 (0.9 to 1.7, n=3) |
| playback_duration_ms | 1947 (1946 to 1951, n=3) |
| script_ms_per_frame | 2.26 (2.14 to 2.3, n=3) |
| script_ms_per_frame_bin_p95 | 2.46 (2.36 to 2.52, n=3) |
| tap_to_route_visible_ms | 886 (871 to 920, n=3) |
| task_ms_per_frame | 6 (5.7 to 6.13, n=3) |
| task_ms_per_frame_bin_median | 5.87 (5.77 to 6.35, n=3) |
| task_ms_per_frame_bin_p95 | 6.28 (5.95 to 6.48, n=3) |
| window_ms | 1947 (1946 to 1951, n=3) |
| cold_map_ready_ms (context) | 1522 (1400 to 1529, n=3) |

Errors: run 4: page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3948/; run 5: page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3948/

## S2 cross-floor GF to 01 by lift (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"} ; 

| Metric | median (range, n) |
|---|---|
| choice_to_floor_switch_ms | 3709 (3693 to 3743, n=3) |
| choice_to_route_visible_ms | 438 (425 to 465, n=3) |
| cpu_bins | 22 (22 to 22, n=3) |
| floor_switch_to_first_frame_ms | 68 (65 to 68, n=3) |
| fps_avg | 53 (52.2 to 53, n=3) |
| frames | 342 (339 to 342, n=3) |
| frames_over_50ms | 7 (6 to 7, n=3) |
| interval_p50_ms | 16.7 (16.7 to 16.7, n=3) |
| interval_p95_ms | 20.2 (18.3 to 20.9, n=3) |
| longtask_count | 2 (1 to 2, n=3) |
| longtask_max_ms | 278 (258 to 285, n=3) |
| longtask_sum_ms | 335 (258 to 351, n=3) |
| pct_frames_over_33ms | 3.2 (2.9 to 3.6, n=3) |
| playback_duration_ms | 6027 (6026 to 6027, n=3) |
| route_visible_rel_ms | 438 (425 to 465, n=3) |
| script_ms_per_frame | 3.3 (3.11 to 3.73, n=3) |
| script_ms_per_frame_bin_p95 | 8.11 (7.58 to 10.06, n=3) |
| switch_rel_ms | 3709 (3693 to 3743, n=3) |
| task_ms_per_frame | 6.48 (6.06 to 6.97, n=3) |
| task_ms_per_frame_bin_median | 5.06 (4.6 to 5.22, n=3) |
| task_ms_per_frame_bin_p95 | 14.23 (10.45 to 15.43, n=3) |
| window_ms | 6450 (6436 to 6481, n=3) |
| cold_map_ready_ms (context) | 1536 (1456 to 1543, n=3) |

Errors: run 4: page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3948/; run 5: page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3948/

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"} ; 

| Metric | median (range, n) |
|---|---|
| first.floor_change_to_first_frame_ms | 372 (307 to 433, n=3) |
| first.longtask_count_pm1s | 6 (6 to 6, n=3) |
| first.longtask_sum_pm1s_ms | 800 (758 to 843, n=3) |
| revisit.floor_change_to_first_frame_ms | 50 (49 to 53, n=3) |
| revisit.longtask_count_pm1s | 0 (0 to 0, n=3) |
| revisit.longtask_sum_pm1s_ms | 0 (0 to 0, n=3) |
| cold_map_ready_ms (context) | 1524 (1484 to 1542, n=3) |

Errors: run 4: page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3948/; run 5: page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3948/

## S7 same-floor speculative Go here (1920x1080)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"} ; 

| Metric | median (range, n) |
|---|---|
| select_longtask_count | 1 (1 to 1, n=2) |
| select_longtask_max_ms | 76.5 (74 to 79, n=2) |
| tap_to_route_visible_ms | 175 (173 to 177, n=2) |
| cold_map_ready_ms (context) | 1550 (1543 to 1557, n=2) |

Errors: run 3: page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3948/; run 4: page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3948/; run 5: page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3948/

## S8 cross-floor speculative Go here (1920x1080)

GPU: {"renderer":"ANGLE (NVIDIA, NVIDIA GeForce GTX 1660 Ti (0x00002182) Direct3D11 vs_5_0 ps_5_0, D3D11)","vendor":"Google Inc. (NVIDIA)","version":"WebGL 2.0 (OpenGL ES 3.0 Chromium)"} ; 

| Metric | median (range, n) |
|---|---|
| choice_to_route_visible_ms | 208 (206 to 210, n=2) |
| dialog_longtask_count | 0 (0 to 0, n=2) |
| dialog_longtask_max_ms | 0 (0 to 0, n=2) |
| go_to_dialog_ms | 126.5 (122 to 131, n=2) |
| select_longtask_count | 1 (1 to 1, n=2) |
| select_longtask_max_ms | 59 (53 to 65, n=2) |
| tap_to_route_visible_ms | 334 (328 to 340, n=2) |
| cold_map_ready_ms (context) | 1509 (1507 to 1511, n=2) |

Errors: run 3: page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3948/; run 4: page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3948/; run 5: page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3948/

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

