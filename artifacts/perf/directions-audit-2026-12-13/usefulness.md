# Usefulness of generated directions

Source: `usefulness.json` (per route), produced by `scripts/usefulness-timing.mjs`. Scope: every routed case of the correctness run (accessible filter off): 16,578 of 21,282 cases had a route. Single-floor: 4,662 routes (GF, 01, 02). Cross-floor: 11,916 routes.

## Counts per route

| Scope | Routes | Instructions median / P90 / max | Direction turns median / max |
|---|---:|---|---|
| All | 16,578 | 21 / 32 / 49 | 12 / 35 |
| Single floor | 4,662 | 14 / 27 / 40 | 8 / 31 |
| Cross floor | 11,916 | 23 / 33 / 49 | 14 / 35 |

## Short legs (distance = leg the instruction leads into, map units)

Metres are not known (`metersPerUnit` is null), so these are drawing units.

- Legs with a distance field: 198,548 (all routes).
- Legs under 5 units: 69,258 (35%). Legs under 20 units: 75,287 (38%).
- Routes with at least one leg under 5 units: 13,021 of 16,578 (79%).
- Many legs are 0.1 to 1.6 units long, for example the 0.17-unit start leg and the 0.11, 0.4, 0.49 and 1.64-unit legs in Examples 1, 3 and 5. These come from micro-segments near approach nodes and spurs in the drawing, not from walking distance.

## Repeats

- Same instruction type at the same node, back to back: 318 routes (all routes). This is the duplicate case the app would show twice.
- Generic texts repeat by design ("Turn right." appears many times on one route). Repeated-text totals are therefore not a defect measure and are not reported as one.

## Landmarks and distances

- Instructions that name a room, door, desk or sign: 0 of all instruction texts (en). Every direction is a bare turn with no landmark.
- Metre words in instruction text (en or ar): 0. Instruction `distanceUnit` set to `meter`: 0. Distances are only numbers in the data; the UI does not render them. Route total shows "Route on floor plan" when the scale is unconfirmed (`WayfindingApp.tsx` line 431), so no metres are invented on screen.
- Digits in text: 7,080, all from cross-floor transitions ("to floor 01").

## Reversal spurs

Route-level U-turns come from geometry spurs (details in `disagreements.md`): 5,502 turn occurrences at 32 distinct junctions. One junction, `B03-01-j157410` (floor 01), appears in 1,137 routes and is announced "Turn left" in one direction and "Turn right" in the other.

## Interior door pass-throughs

Routes that pass through a room door or entrance node as an intermediate waypoint (not start or end), from `interior-doors.json`:

- Routes affected: 7,272 of 16,578 (44%). Single floor: 888 of 4,662 (19%). Cross floor: 6,384 of 11,916 (54%).
- Six distinct interior door nodes. The top one is `B03-01-F-19-approach` (floor 01, VALVE ROOM, a service room; its room note says access is unverified). It is used as a waypoint on 6,394 route occurrences, through the `admin-*` corridor edge to the lift transition. Routes to and from the lift therefore pass through a service-room doorway.
- Next: `B03-GF-G-18-approach` (954 occurrences) and `B03-GF-G-19-approach` (640). On GF, the route to G-28 passes the G-27 door node and gets "Enter the corridor" there (Example 1).

## Example routes (five, en and ar)

Selection rules are in `examples.json` `_rules`: median instruction count per group (GF, 02, GF to 01), the maximum on GF, and the first floor 01 route with a U-turn turn.

### Example 1: GF, median instruction count (10)

Route `single|GF|B03-GF-G-01-approach|B03-GF-G-28-approach|false`. 10 instructions, 847.97 map units (distance unit: map-unit; metres not shown).

| # | Type | Leg after (map units) | English | Arabic |
|---:|---|---:|---|---|
| 1 | start | 0.17 | Start here and follow the route. | ابدأ من هنا واتبع المسار. |
| 2 | enter-corridor | - | Enter the corridor. | ادخل الممر. |
| 3 | right | 204.12 | Turn right. | انعطف يميناً. |
| 4 | continue | 65.44 | Continue straight. | تابع السير مباشرة. |
| 5 | right | 145.79 | Turn right. | انعطف يميناً. |
| 6 | continue | 369.7 | Continue straight. | تابع السير مباشرة. |
| 7 | left | 62.18 | Turn left. | انعطف يساراً. |
| 8 | slight-left | 0.58 | Bear slightly left. | اتجه قليلاً إلى اليسار. |
| 9 | enter-corridor | - | Enter the corridor. | ادخل الممر. |
| 10 | arrival | 0 | You have arrived at your destination. | لقد وصلت إلى وجهتك. |

### Example 2: GF, most instructions (20)

Route `single|GF|B03-GF-G-13-approach|B03-GF-G-32-approach|false`. 20 instructions, 2280.06 map units (distance unit: map-unit; metres not shown).

| # | Type | Leg after (map units) | English | Arabic |
|---:|---|---:|---|---|
| 1 | start | 10.03 | Start here and follow the route. | ابدأ من هنا واتبع المسار. |
| 2 | left | 31.71 | Turn left. | انعطف يساراً. |
| 3 | enter-corridor | - | Enter the corridor. | ادخل الممر. |
| 4 | left | 163.25 | Turn left. | انعطف يساراً. |
| 5 | continue | 35.26 | Continue straight. | تابع السير مباشرة. |
| 6 | right | 219.57 | Turn right. | انعطف يميناً. |
| 7 | slight-right | - | Bear slightly right. | اتجه قليلاً إلى اليمين. |
| 8 | right | - | Turn right. | انعطف يميناً. |
| 9 | slight-right | 53.96 | Bear slightly right. | اتجه قليلاً إلى اليمين. |
| 10 | continue | 62.33 | Continue straight. | تابع السير مباشرة. |
| 11 | left | 296.98 | Turn left. | انعطف يساراً. |
| 12 | continue | 1079.47 | Continue straight. | تابع السير مباشرة. |
| 13 | left | 50.43 | Turn left. | انعطف يساراً. |
| 14 | slight-right | 231.53 | Bear slightly right. | اتجه قليلاً إلى اليمين. |
| 15 | slight-right | - | Bear slightly right. | اتجه قليلاً إلى اليمين. |
| 16 | slight-left | - | Bear slightly left. | اتجه قليلاً إلى اليسار. |
| 17 | right | - | Turn right. | انعطف يميناً. |
| 18 | continue | 43.88 | Continue straight. | تابع السير مباشرة. |
| 19 | destination-left | 1.64 | Your destination is on the left. | وجهتك على اليسار. |
| 20 | arrival | 0 | You have arrived at your destination. | لقد وصلت إلى وجهتك. |

### Example 3: floor 01, U-turn at a spur (21)

Route `single|01|B03-01-F-07-approach|B03-01-F-23-approach|false`. 21 instructions, 1217.36 map units (distance unit: map-unit; metres not shown).

| # | Type | Leg after (map units) | English | Arabic |
|---:|---|---:|---|---|
| 1 | start | 4.46 | Start here and follow the route. | ابدأ من هنا واتبع المسار. |
| 2 | left | - | Turn left. | انعطف يساراً. |
| 3 | continue | 34.98 | Continue straight. | تابع السير مباشرة. |
| 4 | enter-corridor | - | Enter the corridor. | ادخل الممر. |
| 5 | right | 129.21 | Turn right. | انعطف يميناً. |
| 6 | slight-left | 0.42 | Bear slightly left. | اتجه قليلاً إلى اليسار. |
| 7 | right | 0.4 | Turn right. | انعطف يميناً. |
| 8 | left | 137.83 | Turn left. | انعطف يساراً. |
| 9 | continue | 374.96 | Continue straight. | تابع السير مباشرة. |
| 10 | left | 97.18 | Turn left. | انعطف يساراً. |
| 11 | slight-right | 1.37 | Bear slightly right. | اتجه قليلاً إلى اليمين. |
| 12 | right | 102.57 | Turn right. | انعطف يميناً. |
| 13 | left | 228.66 | Turn left. | انعطف يساراً. |
| 14 | left | 0.17 | Turn left. | انعطف يساراً. |
| 15 | slight-left | 0.49 | Bear slightly left. | اتجه قليلاً إلى اليسار. |
| 16 | continue | 0.11 | Continue straight. | تابع السير مباشرة. |
| 17 | slight-right | 62.33 | Bear slightly right. | اتجه قليلاً إلى اليمين. |
| 18 | right | 0.48 | Turn right. | انعطف يميناً. |
| 19 | right | 23 | Turn right. | انعطف يميناً. |
| 20 | destination-right | 18.74 | Your destination is on the right. | وجهتك على اليمين. |
| 21 | arrival | 0 | You have arrived at your destination. | لقد وصلت إلى وجهتك. |

### Example 4: floor 02, median (9)

Route `single|02|B03-02-S-05-approach|B03-02-S-13-approach|false`. 9 instructions, 925.42 map units (distance unit: map-unit; metres not shown).

| # | Type | Leg after (map units) | English | Arabic |
|---:|---|---:|---|---|
| 1 | start | 54.88 | Start here and follow the route. | ابدأ من هنا واتبع المسار. |
| 2 | right | 70.08 | Turn right. | انعطف يميناً. |
| 3 | enter-corridor | - | Enter the corridor. | ادخل الممر. |
| 4 | left | 148.2 | Turn left. | انعطف يساراً. |
| 5 | continue | 319.27 | Continue straight. | تابع السير مباشرة. |
| 6 | right | 36.33 | Turn right. | انعطف يميناً. |
| 7 | continue | 275.08 | Continue straight. | تابع السير مباشرة. |
| 8 | destination-right | 21.57 | Your destination is on the right. | وجهتك على اليمين. |
| 9 | arrival | 0 | You have arrived at your destination. | لقد وصلت إلى وجهتك. |

### Example 5: GF to 01, cross-floor, median (25)

Route `cross|GF>01|B03-transition-escalator-west|B03-GF-G-01-approach|B03-01-F-23-approach|false`. 25 instructions, 1961.07 map units (distance unit: map-unit; metres not shown).

| # | Type | Leg after (map units) | English | Arabic |
|---:|---|---:|---|---|
| 1 | start | 0.17 | Start here and follow the route. | ابدأ من هنا واتبع المسار. |
| 2 | enter-corridor | - | Enter the corridor. | ادخل الممر. |
| 3 | right | 204.12 | Turn right. | انعطف يميناً. |
| 4 | continue | 65.44 | Continue straight. | تابع السير مباشرة. |
| 5 | right | 145.79 | Turn right. | انعطف يميناً. |
| 6 | slight-right | 42.77 | Bear slightly right. | اتجه قليلاً إلى اليمين. |
| 7 | escalator | 0 | Take the escalator to floor 01. | استخدم السلم الكهربائي إلى الطابق 01. |
| 8 | continue | 56.67 | Continue straight. | تابع السير مباشرة. |
| 9 | right | 57.59 | Turn right. | انعطف يميناً. |
| 10 | continue | 340.25 | Continue straight. | تابع السير مباشرة. |
| 11 | left | 0.4 | Turn left. | انعطف يساراً. |
| 12 | left | 137.83 | Turn left. | انعطف يساراً. |
| 13 | continue | 374.96 | Continue straight. | تابع السير مباشرة. |
| 14 | left | 97.18 | Turn left. | انعطف يساراً. |
| 15 | slight-right | 1.37 | Bear slightly right. | اتجه قليلاً إلى اليمين. |
| 16 | right | 102.57 | Turn right. | انعطف يميناً. |
| 17 | left | 228.66 | Turn left. | انعطف يساراً. |
| 18 | left | 0.17 | Turn left. | انعطف يساراً. |
| 19 | slight-left | 0.49 | Bear slightly left. | اتجه قليلاً إلى اليسار. |
| 20 | continue | 0.11 | Continue straight. | تابع السير مباشرة. |
| 21 | slight-right | 62.33 | Bear slightly right. | اتجه قليلاً إلى اليمين. |
| 22 | right | 0.48 | Turn right. | انعطف يميناً. |
| 23 | right | 23 | Turn right. | انعطف يميناً. |
| 24 | destination-right | 18.74 | Your destination is on the right. | وجهتك على اليمين. |
| 25 | arrival | 0 | You have arrived at your destination. | لقد وصلت إلى وجهتك. |
