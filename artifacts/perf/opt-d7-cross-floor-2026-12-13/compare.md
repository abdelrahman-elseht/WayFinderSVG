# base (before) vs d7 (after): 3x CPU, real GTX 1660 Ti, 1080p, production builds, no-scroll harness. median (min-max) n

## cold (fresh profile per run)

| Metric | base | d7 |
|---|---|---|
| S1 task ms/frame | 5.98 (5.94-6.47) n=5 | 5.95 (5.41-6.08) n=5 |
| S1 frames over 50 ms | 0 (0-1) n=5 | 0 (0-0) n=5 |
| S2 switch to first frame | 68 (62-78) n=5 | 107 (99-120) n=5 |
| S2 frames over 50 ms | 7 (4-8) n=5 | 6 (5-6) n=5 |
| S2 task ms/frame | 6.52 (6.11-6.87) n=5 | 6.33 (6.1-6.59) n=5 |
| S2 choice to route visible | 441 (410-460) n=5 | 433 (416-440) n=5 |
| S3 first switch to first frame | 398 (341-470) n=5 | 448 (349-484) n=5 |
| S4 revisit first frame | 51 (49-68) n=5 | 66 (51-67) n=5 |
| S7 Go here to route visible (same floor) | 173 (165-187) n=5 | 165 (161-181) n=5 |
| S7 longest task within 1.5 s after selecting | 74 (69-75) n=5 | 0 (0-0) n=5 |
| S8 longest task within 1.5 s after selecting (goal <=50) | 57 (56-61) n=5 | 0 (0-0) n=5 |
| S8 Go here to dialog (goal <=100) | 110 (100-117) n=5 | 91 (83-96) n=5 |
| S8 choice to route visible, dwell (goal <=100) | 203 (199-214) n=5 | 191 (177-198) n=5 |
| S8 Go here to route visible | 315 (298-331) n=5 | 283 (260-290) n=5 |
| S8 longest long task while dialog open (goal 0) | 0 (0-0) n=5 | 0 (0-0) n=5 |

S8 with no dwell on the dialog (choice tapped at once):

| Metric | base | d7 |
|---|---|---|
| S8 choice to route visible, dwell (goal <=100) | 226 (207-240) n=5 | 217 (205-225) n=5 |
| S8 longest long task while dialog open (goal 0) | 0 (0-0) n=5 | 0 (0-0) n=5 |

## warm (persistent profile, run 1 dropped)

| Metric | base | d7 |
|---|---|---|
| S1 task ms/frame | 5.94 (5.52-6.14) n=5 | 6.06 (5.63-6.19) n=5 |
| S1 frames over 50 ms | 0 (0-1) n=5 | 0 (0-1) n=5 |
| S2 switch to first frame | 66 (61-81) n=5 | 81 (71-115) n=5 |
| S2 frames over 50 ms | 3 (2-5) n=5 | 2 (2-4) n=5 |
| S2 task ms/frame | 6.46 (6.16-6.62) n=5 | 6.51 (6.39-7.33) n=5 |
| S2 choice to route visible | 417 (394-443) n=5 | 448 (418-495) n=5 |
| S3 first switch to first frame | 350 (320-457) n=5 | 413 (376-421) n=5 |
| S4 revisit first frame | 53 (51-67) n=5 | 66 (51-67) n=5 |
| S7 Go here to route visible (same floor) | 189 (177-193) n=5 | 197 (195-200) n=5 |
| S7 longest task within 1.5 s after selecting | 74 (68-75) n=5 | 0 (0-0) n=5 |
| S8 longest task within 1.5 s after selecting (goal <=50) | 63 (59-68) n=5 | 0 (0-0) n=5 |
| S8 Go here to dialog (goal <=100) | 110 (106-138) n=5 | 92 (85-93) n=5 |
| S8 choice to route visible, dwell (goal <=100) | 218 (212-224) n=5 | 201 (182-213) n=5 |
| S8 Go here to route visible | 333 (317-355) n=5 | 293 (267-304) n=5 |
| S8 longest long task while dialog open (goal 0) | 0 (0-0) n=5 | 0 (0-0) n=5 |

S8 with no dwell on the dialog (choice tapped at once):

| Metric | base | d7 |
|---|---|---|
| S8 choice to route visible, dwell (goal <=100) | 226 (215-231) n=5 | 223 (192-229) n=5 |
| S8 longest long task while dialog open (goal 0) | 0 (0-0) n=5 | 0 (0-0) n=5 |

## S3/S4, 10 runs, cold

| Metric | base | d7 |
|---|---|---|
| S3 first switch to first frame | 372 (328-503) n=10 | 434 (388-499) n=10 |
| S4 revisit first frame | 51.5 (50-68) n=10 | 58.5 (49-68) n=10 |

## S2/S3/S4 interleaved A/B (3x CPU, cold profile, same run order, 10 runs each; scripts/ab-gen.sh, ab-sum.mjs)

| Pass | base S2 | variant S2 | variant |
|---|---|---|---|
| ab (3 reps) | 65 (59-71) | 109 (63-123) | d7 as measured |
| bsA | 65 | 113 / 94 | d7 / popup deferral off |
| bsB | 66 | 108 | + url update sync |
| bsC | 67 | 87 | + RoomPopup measure as before |
| bsD | 66 | 84 | + card clamp check and dialog focus as before |
| bsE | 65 | 84 | + CSS rule removed, dialog idle jobs off |
| bsF | 64 vs 65 | | control: base build on a second server |
| bsG | 66 | 83 | + startTransition, popup focus rAF, driver guard off |
| bsH | 65 | 85 | + playback memo chain as before |
| bsI | 66 | 112 (d7) / 106 | final tree, deferral only for a selected room |
| bsJ | | 116 | final tree + follow card measured at once |

S3 first switch and S4 revisit show no consistent difference: base S3 372-438 across passes, variants 372-472; S4 51-67 for both (first/second pass noise).

## Low reach, S8 quick (3 runs, 3x CPU; scripts/lr-s8.mjs, no target)

| Metric | base | d7 |
|---|---|---|
| select task max (ms) | 72 / 72 / 72 | 68 / 69 / 69 |
| Go here to dialog (ms) | 83 / 79 / 79 | 90 / 74 / 87 |
| choice to dialog closed (ms) | 205 / 237 / 231 | 186 / 191 / 176 |
| long tasks while dialog open | 0 | 0 |
