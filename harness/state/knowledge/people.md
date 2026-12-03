# People lane: cost and levers

The people lane's cost numbers and the levers that cut them (P2-824 onward). Gotchas of the crowd code stay in `characters-ai-combat.md`; this file holds the measured cost table the people tasks (P2-805 to P2-810) plan against.

## People cost now (P2-824, 2026-12-03)

Branch from main cc116cb20 (kurta P2-804 merged), M2 Pro, other apps open (owner 2026-12-03: "Keep them open"), Metal, window parked. Scenarios `people_cost_now` (15:00) and `people_cost_now_evening` (19:30), script `golden_pd01_people_cost.js` with measureOnly, shots, leverFar, leverNear. GPU ms is the frame with people and animals drawn minus hidden under the GPU ballast (4 pairs, median). Budgets: perf_budgets.json `systems.gpuMs.people` {"ms": 0.6} and `systems.cpuMs.animation` {"ms": 1} (the scenario's sim tick line is 1,000 us). Baseline P2-770 (GOLDEN_STREET.md 11a, load 2.8): crossing_chowk 2.065 ms, market_fp_n 1.406 ms.

| View, time | 1 min load | People GPU ms | Sim tick avg / p95 us | Frame cpu delta ms (holds the GPU wait) | People draw calls / frame | Alive, in view | Triangles near / mid / far (people) |
|---|---|---|---|---|---|---|---|
| crossing_chowk 15:00 | 6.9 (other runs: 7.6, 17.2) | 2.312 (2.355, 2.125) | 827 / 1,076 | 2.546 | 1,126 / 2,706 | 252, 76 | 0 / 119k (53) / 258k (115) |
| market_fp_n 15:00 | 6.9 (7.6, 17.2) | 1.652 (1.562, 1.469) | 823 / 1,073 | 1.854 | 1,130 / 2,886 | 250, 45 | 9k (1) / 66k (30) / 302k (135) |
| crossing_chowk 19:30 | 6.9 (13.3) | 1.895 (1.948) | 590 / 851 | 2.280 | 1,119 / 2,739 | 179, 45 | 0 / 94k (41) / 170k (75) |
| market_fp_n 19:30 | 6.9 (13.3) | 1.232 (1.104) | 539 / 662 | 1.574 | 1,121 / 2,910 | 179, 42 | 0 / 53k (24) / 208k (88) |

rig/crowd on disk 67.25 MB (93 .res files; budget 65 MB, test_crowd_blend.gd ceiling 68): drawn rows 32.77 MB plus their 16 clip files 15.13 MB (47.90 MB); weight 0 rows nothing on the street draws 13.17 MB plus 5 clip files of bodies only those rows use 6.19 MB (19.36 MB). Near triangles of the 47 street rows (all dressed): min 7,886 (o2f), median 10,830 (o3m, o4m), max 19,584 (o6m); 11 rows over 14,000: o1m 17,267 (7 rows), o2m 18,877 (3), o6m 19,584 (2 rows, teen 19,583).

Measured splits (day): the far level (people_*_lod2, 40 to 135 m, drawn with the mid mesh since P2-768) costs 0.585 to 0.621 ms and 76 to 78 draw calls; the near level with no one near (crossing_chowk) costs 510 draw calls and -0.04 ms GPU (512 at market_fp_n with one person, 0.09 ms). So the mid level (8 to 40 m, shadow casting) holds about 1.7 ms of crossing_chowk's 2.31 for 119k triangles, while the far level draws 258k unshadowed triangles for 0.62: the mid's own triangles at that rate are about 0.3 ms, the rest (about 1.4 ms) is its shadow passes (the level node's custom AABB is the whole zone box, so every sun cascade draws all of it).

## The three levers (expected gain from the numbers above; measure each with people_cost_now and _evening)

| Lever | What | Expected gain | Cost (hours) | Evidence |
|---|---|---|---|---|
| 1. Level of detail (mid level) | Mid people cast a shadow only within about 15 m (a 15 to 40 m band with the same mid mesh and shadow off), then a mid ceiling of 2,000 triangles instead of 3,500 | 0.8 to 1.2 ms at crossing_chowk by day, 0.5 to 0.8 at market_fp_n (estimate) | 3 to 4 (plus a shot check that people at 15 to 40 m still read as standing on the ground) | mid about 1.7 ms of 2.31 for 119k triangles, far 0.62 ms for 258k without shadow |
| 2. Draw call merge | Hide each level node while it holds no one (visible only with people in it), then one surface for body and hair where the hair material allows | about 500 draw calls a view by day and at 19:30 (frame 2,706 to 2,910 down to about 2,200 to 2,400, under the 2,500 warn); CPU render 0.3 to 0.5 ms (estimate); GPU about 0 | 1 to 2 (empty nodes), 4 to 6 (one surface) | the empty near level alone: 510 draw calls, -0.04 ms GPU |
| 3. Far impostors | One MultiMesh of camera-facing cards for 40 to 135 m (an atlas of 8 directions per outfit row and walk phase, look colours as masks) | 0.4 to 0.55 ms by day, 0.35 to 0.5 at 19:30, about 75 draw calls to 2 | 10 to 14 (a far mesh of about 900 triangles with a hair cap instead: about 0.35 ms for 3 to 4) | the far level hidden: 0.585 to 0.621 ms and 76 to 78 draw calls by day, 0.432 to 0.526 ms at 19:30 |

All three together bring crossing_chowk by day from 2.31 to about 0.6 to 1.0 ms; lever 1 first (largest), lever 2 next (cheapest, and the frame's draw call line). Memory is apart from these: move the weight 0 rows and their clip files out of rig/crowd (19.36 MB) to bring it to about 48 MB.
