# D3 vs D5 (same harness, 3x CPU, real GTX 1660 Ti, 1920x1080, production builds, 5 runs per set run back to back, median (min-max))

| Metric | D3 (before) | D5 (after) |
|---|---|---|
| S1 task ms/frame | 4.71 (4.21-8.56) | 4.65 (4.13-4.83) |
| S1 fps | 59.4 (58.3-60.1) | 59 (58.7-59.4) |
| S1 frames over 50 ms | 0 (0-1) | 0 (0-1) |
| S2 switch to first frame | 336 (328-340) | 330 (322-349) |
| S2 frames over 50 ms | 5 (5-6) | 6 (6-6) |
| S2 longest task | 268 (258-276) | 268 (260-312) |
| S2 long-task sum | 507 (486-573) | 503 (484-622) |
| S2 task ms/frame | 6.33 (6.22-7.3) | 6.97 (6.3-7.31) |
| S2 choice to route visible | 460 (447-482) | 467 (459-526) |
| S3 first switch to first frame | 444 (347-471) | 414 (337-427) |
| S3 long-task sum +-1s | 806 (790-840) | 803 (660-889) |
| S4 revisit first frame | 53 (52-65) | 53 (50-65) |
| S5 same-floor tap to route visible, no selection beforehand (direct) | 733 (698-2963) | 864 (844-973) |
| S7 same-floor: Go here to route visible, room selected 1.5 s before (goal <=100) | 194 (191-237) | 229 (194-260) |
| S7 longest task within 1.5 s after selecting a room (goal <=50) | 430 (405-485) | 151 (143-213) |
| S7 long tasks after selecting (count) | 5 (4-5) | 3 (3-3) |
| S8 cross-floor: Go here to dialog | 192 (185-217) | 139 (127-157) |
| S8 cross-floor: choice to route visible | 310 (298-315) | 306 (295-332) |
| S8 cross-floor: Go here to route visible (dialog + choice) (goal <=150) | 507 (482-528) | 446 (422-471) |
| S8 longest task within 1.5 s after selecting a room (goal <=50) | 204 (194-206) | 55 (0-75) |
| S8 long tasks after selecting (count) | 7 (6-7) | 1 (0-2) |

## Visitor-like dwell variant (3 s after load, 2.5 s on the dialog)

| Metric | D3 (before) | D5 (after) |
|---|---|---|
| S2 switch to first frame | 332 (319-350) | 334 (316-350) |
| S2 frames over 50 ms | 4 (4-5) | 4 (4-4) |
| S2 longest task | 142 (139-155) | 139 (137-149) |
| S2 long-task sum | 290 (274-313) | 282 (277-305) |
| S2 task ms/frame | 5.63 (5.62-6.02) | 5.49 (5.24-5.78) |
| S2 choice to route visible | 216 (197-242) | 205 (196-215) |
| S3 first switch to first frame | 104 (102-119) | 103 (100-115) |
| S3 long-task sum +-1s | 0 (0-0) | 0 (0-0) |
| S4 revisit first frame | 52 (49-65) | 52 (50-66) |

## Extra runs (same harness, builds run back to back)

| Metric | D3 | D5 |
|---|---|---|
| S3 first switch to first frame, 10 runs (median, min-max) | 394.5 (336-488) | 404 (346-3257, one outlier) |
| S3 long-task sum +-1s, 10 runs | 769.5 | 751 |
| S2 task ms/frame, 15 runs | 6.75 | 7.08 (+4.9%) |
| S2 frames over 50 ms, 15 runs | 5 | 6 |
| S2 longest task, 15 runs | 268 | 267 |
| S2 long-task sum, 15 runs | 507 | 503 |
| S2 switch to first frame, 15 runs | 340 | 343 |
| S2 choice to route visible, 15 runs | 464 | 467 |
| Worker JS heap after load / same-floor job / cross-floor job | n/a | 13.6 / 13.7 / 14.1 MB |

D5 numbers before the 1.5 s background warm-up delay are kept in runs/d5-before-delay (S3 first switch 473 ms median over 10 runs).
