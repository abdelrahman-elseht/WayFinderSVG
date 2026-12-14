# D5 vs D6 (same harness, 3x CPU, real GTX 1660 Ti, 1920x1080, production builds, 5 runs per set run back to back, median (min-max))

| Metric | D5 (before) | D6 (after) |
|---|---|---|
| S1 task ms/frame | 4.29 (4.11-4.78) | 4.6 (4.15-5.86) |
| S1 fps | 58.9 (58.3-59.4) | 59.6 (59.1-59.9) |
| S1 frames over 50 ms | 0 (0-1) | 0 (0-1) |
| S2 switch to first frame | 331 (318-349) | 150 (145-153) |
| S2 frames over 50 ms | 6 (6-6) | 5 (4-5) |
| S2 longest task | 266 (258-309) | 271 (259-308) |
| S2 long-task sum | 497 (476-600) | 333 (265-437) |
| S2 task ms/frame | 6.69 (6.41-7.41) | 6.58 (6.15-6.77) |
| S2 choice to route visible | 477 (435-501) | 456 (445-492) |
| S3 first switch to first frame | 394 (374-471) | 397 (366-482) |
| S3 long-task sum +-1s | 775 (682-899) | 763 (735-898) |
| S4 revisit first frame | 53 (50-60) | 52 (51-66) |
| S5 same-floor tap to route visible, no selection beforehand (direct) | 962 (846-982) | 834 (817-903) |
| S7 same-floor: Go here to route visible, room selected 1.5 s before (goal <=100) | 238 (192-242) | 177 (158-207) |
| S7 longest task within 1.5 s after selecting a room (goal <=50) | 147 (136-162) | 73 (67-85) |
| S7 long tasks after selecting (count) | 3 (3-3) | 2 (2-2) |
| S8 cross-floor: Go here to dialog | 124 (123-140) | 141 (122-144) |
| S8 cross-floor: choice to route visible | 295 (286-329) | 273 (246-281) |
| S8 cross-floor: Go here to route visible (dialog + choice) (goal <=150) | 423 (410-456) | 414 (386-425) |
| S8 longest task within 1.5 s after selecting a room (goal <=50) | 108 (78-123) | 154 (84-193) |
| S8 long tasks after selecting (count) | 2 (1-2) | 2 (2-2) |

## S3/S4, 10 runs each

| Metric | D5 (before) | D6 (after) |
|---|---|---|
| S3 first switch to first frame | 401 (336-485) | 386 (326-532) |
| S3 long-task sum +-1s | 782.5 (699-908) | 824 (739-865) |
| S4 revisit first frame | 51 (50-66) | 60 (49-68) |
