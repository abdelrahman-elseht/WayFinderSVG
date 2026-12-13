# Direction disagreements

Source: `correctness.json` and `disagreements-raw.json`, produced by `scripts/correctness.mjs` (all single-floor pairs on GF, 01, 02 and every cross-floor pair, accessible filter off, 16578 routed cases of 21282).

## Turn direction (left, right, slight)

- Turns compared: 201681. Sign agreement: 194010. Sign or class disagreement: **0**.
- Turns within 14-16 or 44-46 degrees of a threshold (not judged): 2169.
- U-turn-like reversals (|delta| > 170 degrees, not judged as left or right): 5502 occurrences at 32 distinct sites. See the reversal table below.
- Instruction count mismatches against computed turns: 0.

## Destination side (room side vs instruction)

- Destination checks: 11535. Agree: 9705. Ambiguous (room within 10 degrees of straight ahead, or behind): 960. Mismatch: **870**, of which 5 come from a spike at the final junction.
- Mismatches are concentrated in 12 destination rooms. In the nine rooms that have a candidate polygon, the door node lies outside that polygon, so the room centroid can sit on the opposite side of the corridor from the door that the route actually enters. The instruction follows the door node.

| Room | Mismatches |
|---|---:|
| B03-GF-G-44 | 162 |
| B03-GF-G-05 | 161 |
| B03-01-F-21 | 150 |
| B03-02-S-09 | 111 |
| B03-02-S-13 | 111 |
| B03-02-S-24 | 110 |
| B03-01-F-50 | 53 |
| B03-01-F-15 | 5 |
| B03-01-F-11 | 2 |
| B03-01-F-13 | 2 |
| B03-01-F-12 | 2 |
| B03-GF-G-17 | 1 |

## Worst 20 destination disagreements

Ranked by the absolute angle between the walking heading and the room centroid (larger = stronger conflict). Angle is in degrees; positive = room on the right, using the y-down convention in `usefulness-timing` and `audit-lib.mjs`.

| # | From | To | Node | Room | Room angle (deg) | Room side | Instruction | Final junction delta (deg) | Spike at junction |
|---|---|---|---|---|---:|---|---|---:|---|
| 1 | B03-01-F-12-approach | B03-01-F-11-approach | B03-01-F-11-approach | B03-01-F-11 | -156.83 | left | destination-right | 179.17 | yes |
| 2 | B03-01-F-13-approach | B03-01-F-11-approach | B03-01-F-11-approach | B03-01-F-11 | -156.83 | left | destination-right | 179.17 | yes |
| 3 | B03-GF-G-14-approach | B03-GF-G-17-approach | B03-GF-G-17-approach | B03-GF-G-17 | -153.58 | left | destination-right | 180 | yes |
| 4 | B03-01-F-07-approach | B03-01-F-50-approach | B03-01-F-50-approach | B03-01-F-50 | 148.14 | right | destination-left | 116.02 | no |
| 5 | B03-01-F-08-approach | B03-01-F-50-approach | B03-01-F-50-approach | B03-01-F-50 | 148.14 | right | destination-left | 116.02 | no |
| 6 | B03-01-F-09-approach | B03-01-F-50-approach | B03-01-F-50-approach | B03-01-F-50 | 148.14 | right | destination-left | 116.02 | no |
| 7 | B03-01-F-31-approach | B03-01-F-50-approach | B03-01-F-50-approach | B03-01-F-50 | 148.14 | right | destination-left | 116.02 | no |
| 8 | B03-01-F-51-approach | B03-01-F-50-approach | B03-01-F-50-approach | B03-01-F-50 | 148.14 | right | destination-left | 116.02 | no |
| 9 | B03-01-F-52-approach | B03-01-F-50-approach | B03-01-F-50-approach | B03-01-F-50 | 148.14 | right | destination-left | 116.02 | no |
| 10 | B03-01-F-53-approach | B03-01-F-50-approach | B03-01-F-50-approach | B03-01-F-50 | 148.14 | right | destination-left | 116.02 | no |
| 11 | B03-01-F-54-approach | B03-01-F-50-approach | B03-01-F-50-approach | B03-01-F-50 | 148.14 | right | destination-left | 116.02 | no |
| 12 | B03-01-F-55-approach | B03-01-F-50-approach | B03-01-F-50-approach | B03-01-F-50 | 148.14 | right | destination-left | 116.02 | no |
| 13 | B03-01-F-56-approach | B03-01-F-50-approach | B03-01-F-50-approach | B03-01-F-50 | 148.14 | right | destination-left | 116.02 | no |
| 14 | B03-01-F-59-approach | B03-01-F-50-approach | B03-01-F-50-approach | B03-01-F-50 | 148.14 | right | destination-left | 116.02 | no |
| 15 | B03-01-j14701 | B03-01-F-50-approach | B03-01-F-50-approach | B03-01-F-50 | 148.14 | right | destination-left | 116.02 | no |
| 16 | B03-01-j48198 | B03-01-F-50-approach | B03-01-F-50-approach | B03-01-F-50 | 148.14 | right | destination-left | 116.02 | no |
| 17 | B03-01-j89917 | B03-01-F-50-approach | B03-01-F-50-approach | B03-01-F-50 | 148.14 | right | destination-left | 116.02 | no |
| 18 | B03-GF-G-01-approach | B03-01-F-50-approach | B03-01-F-50-approach | B03-01-F-50 | 148.14 | right | destination-left | 116.02 | no |
| 19 | B03-GF-G-04-approach | B03-01-F-50-approach | B03-01-F-50-approach | B03-01-F-50 | 148.14 | right | destination-left | 116.02 | no |
| 20 | B03-GF-G-05-approach | B03-01-F-50-approach | B03-01-F-50-approach | B03-01-F-50 | 148.14 | right | destination-left | 116.02 | no |

## Reversal sites (instruction says left or right for a near U-turn)

Top 10 of 32 distinct sites, 5502 route occurrences in total. Two rows at the same vertex mean the same spur is announced as a left in one travel direction and a right in the other.

| # | Node | Vertex | Instruction | Routes affected | Floors |
|---|---|---|---|---:|---|
| 1 | B03-01-j157410 | (1111.27, 1113.06) | left | 1137 | 01, GF>01, 01>GF, 02>01 |
| 2 | B03-01-j157410 | (1111.27, 1113.06) | right | 1137 | 01, GF>01, 01>GF, 01>02 |
| 3 | B03-01-j208698 | (2700, 1416) | right | 444 | 01, GF>01, 02>01 |
| 4 | B03-01-j208698 | (2700, 1416) | left | 444 | 01, 01>GF, 01>02 |
| 5 | B03-01-j197495 | (1265.24, 1328.22) | left | 352 | 01, GF>01, 02>01 |
| 6 | B03-01-j197495 | (1265.24, 1328.22) | right | 352 | 01, 01>GF, 01>02 |
| 7 | B03-GF-v2-j-95364b961a98 | (1308, 1790) | right | 322 | GF, 01>GF, 02>GF |
| 8 | B03-GF-v2-j-0ad9c111e3ce | (1308, 1790) | left | 322 | GF, GF>01, GF>02 |
| 9 | B03-01-j230179 | (2868.43, 1531.34) | left | 296 | 01, GF>01, 02>01 |
| 10 | B03-01-j230179 | (2868.43, 1531.34) | right | 296 | 01, 01>GF, 01>02 |
