# Kiosk perf baseline, 3x CPU throttle, real GPU (2026-12-13)

- URL: http://127.0.0.1:3948/
- Build ID: V1J69QPZg_I6cw50VwLG3 (production, NEXT_DIST_DIR=.next-perf-3x)
- Browser: Chrome persistent-profile (headed, channel chrome; no SwiftShader args)
- CPU throttle: 3x (Emulation.setCPUThrottlingRate). Runs per arm: 6, interleaved. Cache disabled, localhost, no network throttle.
- Cells: median (min to max, n runs). Units ms unless stated.

## S1 same-floor GF playback (1920x1080 DPR 1)

GPU: 

| Metric | median (range, n) |
|---|---|
| cold_map_ready_ms (context) | n/a |

Errors: run 1: page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3948/; run 2: page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3948/; run 3: page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3948/; run 4: page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3948/; run 5: page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3948/; run 6: page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3948/

## S2 cross-floor GF to 01 by lift (1920x1080 DPR 1)

GPU: 

| Metric | median (range, n) |
|---|---|
| cold_map_ready_ms (context) | n/a |

Errors: run 1: page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3948/; run 2: page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3948/; run 3: page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3948/; run 4: page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3948/; run 5: page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3948/; run 6: page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3948/

## S3/S4 floor switch, cold page (1920x1080 DPR 1)

GPU: 

| Metric | median (range, n) |
|---|---|
| cold_map_ready_ms (context) | n/a |

Errors: run 1: page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3948/; run 2: page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3948/; run 3: page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3948/; run 4: page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3948/; run 5: page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3948/; run 6: page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3948/

## S7 same-floor speculative Go here (1920x1080)

GPU: 

| Metric | median (range, n) |
|---|---|
| cold_map_ready_ms (context) | n/a |

Errors: run 1: page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3948/; run 2: page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3948/; run 3: page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3948/; run 4: page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3948/; run 5: page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3948/; run 6: page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3948/

## S8 cross-floor speculative Go here (1920x1080)

GPU: 

| Metric | median (range, n) |
|---|---|
| cold_map_ready_ms (context) | n/a |

Errors: run 1: page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3948/; run 2: page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3948/; run 3: page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3948/; run 4: page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3948/; run 5: page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3948/; run 6: page.goto: net::ERR_CONNECTION_REFUSED at http://127.0.0.1:3948/

## S1 same-floor GF playback (3840x2160 DPR 1)

not measured

## S2 cross-floor GF to 01 by lift (3840x2160 DPR 1)

not measured

