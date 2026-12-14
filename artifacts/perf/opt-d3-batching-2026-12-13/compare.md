# D3+D4 compare (same harness, 3x CPU, real GTX 1660 Ti, 1920x1080, production builds, 5 runs per set run back to back, median (min-max))

| Metric | D2 (before) | D3 (after) |
|---|---|---|
| S1 task ms/frame (goal <=1.7) | 4.76 (4.71-6.53) | 5.15 (4.69-5.63) |
| S1 fps | 59.9 (59.9-59.9) | 59.2 (58.8-59.3) |
| S1 frames over 50 ms | 0 (0-0) | 0 (0-0) |
| S2 switch to first frame (<=150) | 381 (360-401) | 335 (325-353) |
| S2 frames over 50 ms (<=2) | 6 (5-7) | 5 (4-6) |
| S2 longest task (<=150) | 300 (259-307) | 269 (264-315) |
| S2 long-task sum | 504 (466-586) | 503 (488-636) |
| S2 task ms/frame | 7.47 (7.06-7.64) | 6.75 (6.43-7.63) |
| S2 choice to route visible | 499 (446-518) | 474 (472-523) |
| S3 first switch to first frame (<=390) | 474 (452-552) | 463 (323-523) |
| S3 long-task sum +-1s | 817 (799-868) | 842 (738-896) |
| S4 revisit first frame | 101 (99-117) | 65 (52-66) |
| S5 same-floor tap to route visible (no speculation window) | 783 (766-929) | 750 (721-858) |
| S7 same-floor: Go here tap to route visible, room selected 1.5 s before (<=100) | 765 (720-779) | 195 (189-240) |
| S7 long task max after selecting a room (<=50) | 244 (235-258) | 406 (397-474) |
| S8 cross-floor: Go here tap to dialog | 365 (326-511) | 195 (190-208) |
| S8 cross-floor: choice to route visible | 337 (322-369) | 318 (297-322) |
| S8 cross-floor: tap to route visible (dialog + choice) | 731 (690-846) | 513 (492-531) |
| S8 long task max after selecting a room | 152 (151-178) | 202 (194-211) |

## Visitor-like dwell variant (3 s after load, 2.5 s on the dialog)

| Metric | D2 (before) | D3 (after) |
|---|---|---|
| S2 switch to first frame (<=150) | 387 (371-412) | 337 (320-353) |
| S2 frames over 50 ms (<=2) | 6 (4-6) | 4 (3-5) |
| S2 longest task (<=150) | 150 (139-172) | 150 (139-164) |
| S2 long-task sum | 270 (266-300) | 289 (275-301) |
| S2 task ms/frame | 6.53 (5.81-6.84) | 6 (5.2-6.07) |
| S2 choice to route visible | 215 (200-239) | 210 (195-223) |
| S3 first switch to first frame (<=390) | 170 (156-172) | 98 (98-104) |
| S3 long-task sum +-1s | 0 (0-0) | 0 (0-0) |
| S4 revisit first frame | 101 (91-108) | 54 (50-67) |
