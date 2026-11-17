# Grey test: why the same faults come back (P2-238, 2026-11-17)

Read only. No code or data changed. Sources: `harness/reports/greytest/edge_reach.json` and `frame_bake.json` (14:47, frame bake 1657614b827777, pilot 0420ffcc60fb55, written while P2-218 works, so the counts can still move), `heights.json`, `verify_structures.json` (P2-230 run), `verify_spot.json` (P2-231 spot run), `drives.json` (P2-194, old frame 1c6e249574e4f8, in .worktrees/lane2), `harness/data/seam_baseline.json`, the task notes of P2-191 to P2-234, journal.md, decisions.md and knowledge/world-and-map.md. "Where" was worked out by putting each fault's position against the pilot outline (`districts/pilot_centre.geojson`; the 67 pilot joins lie within 17 m of it). "Rounds" counts the grey tasks that carried the fault as open.

## Short answer

The two-bake join is real, but it is not the main problem. It explains about half of the see-through seam pairs and one fault spot that blocks drives (Loha Pul). With the pilot's own OSM input, it also explains nearly all of the reach faults. The faults that lasted longest started elsewhere: road map design data (Mehmaanpur, 5 rounds), mesh rules that fail the same way in both bakes (Tilak island and the CP ramp, both deep inside the pilot, 4 rounds each), and checks that were themselves wrong (slow climbs, 3 rounds). Another pattern: many faults did not "come back". Each round added a new or wider check, and it found faults that had been there all along. The seam check went from 4 known spots (P2-192) to 12,875 pairs when it scanned every tile (P2-231).

## Every carried fault, by where it starts

| Fault | Where | Rounds | Now | A fix at the origin ends the class? |
|---|---|---|---|---|
| **A. The join of the two bakes** | | | | |
| River bed (frame) 2 to 5 m under pilot ground, no face between | Yamuna bank, tiles both bakes write | 2 (P2-231, P2-234) | 6,760 of 12,721 seam pairs (53%), 11 places | Yes: one bake, one ground |
| Loha Pul S017, S018: pilot rail end wall where the line is cut at the outline; the frame builds no rail | Kashmere Gate, on the outline | 4 (P2-192, 230, 231, 218) | S018 still stuck 16 m short (spot run) | Half: the cut wall goes; the 14 m embankment slope is a rail rule |
| Pusa Road A01 step at the pilot junction outline | outline | 3 (P2-193, 218 x2) | open | Yes |
| Ground of one bake over the other's road | 34 tiles both bakes write | hidden | 166 triangles left, gate reads 0 | Yes |
| **B. The pilot's own input (OSM, not the design)** | | | | |
| 100 pilot strips (9.3 km) one-way where the design is two-way | pilot | 3 (P2-193, 218 x2) | reach fault groups inside the pilot: car 3 of 4, auto 8 of 9, two-wheeler 10 of 11 | Yes, by the shared direction rule already decided; a full one-bake is not needed for it |
| Wrong way on pilot lanes (3 places) | pilot | 1 (P2-194) | not re-driven | Probably the same class, not proven |
| **C. Road map design data (stitch)** | | | | |
| Level pieces that end at a ground junction (26 listed) | frame | 4 (P2-191, 192, 230, 231) | 14 blocked in P2-192, 8 in P2-230, 1 in the spot run | Yes, in the design: the remaining ends need ramps drawn |
| Mehmaanpur deck ends and slips | frame | 5 (P2-191 to P2-234) | stuck 11 of 33 old timed drives, among them end to end trip01 and trip02 | Yes, redraw the slips 50 m north in the design |
| NH-48 far foot level junction, S012 beside | frame | 2 (P2-230, 231) | stuck in the spot run; no task owns it | Yes, same class as above |
| Closures that find no place on their arm | 16 frame, 9 pilot, 2 outline | 3 (P2-193, 218 x2) | 34, then 22, now 27 | Mostly data spots that lie across another road |
| **D. Lane model and mesh rules (the same code in both bakes)** | | | | |
| Tilak island and nose seams (ITO) | pilot | 4 (P2-192, 230, 231, 234) | 33 and 7 pairs | Yes, by the wall rule for thin noses |
| CP basement ramp seams | pilot | 4 (P2-192, 230, 231, 234) | one of two fixed; 15 pairs left | Yes, by the dead-end wall rule |
| Kashmere Gate tunnel ramp median slots | pilot side of the outline | 2 (P2-231, 234) | 733 pairs | Yes, in medianfaces |
| Kerb wedge where a fork became a junction | frame (LLR Path, AIIMS) | 3 (P2-230, 231, 234) | open | Yes, in junction.ts |
| Roads on fill with no side face | frame | 1 (P2-231) | 4,340 pairs (34%); in no task's list | Yes, in freewalls |
| Road edge steps over 0.3 m | 115 of 120 listed in the frame | 3 (P2-191, 192, 193) | 148 | Yes, in the lane model |
| **E. Elevation and ground** | | | | |
| Frame ground noise 0.313 m in 25 m against 0.22 | frame (pilot reads 0.16) | 4 (P2-191, 192, 204, 232) | open | Yes, in the frame ground through the warp |
| 15 short clearances (4.59 m), 50 steep grades, 47 limits given up | frame | 3 (P2-191, 192, 230) | unchanged | Partly: compressed design heights |
| R1511 junction step on S020 | frame | 3 (P2-230, 231, 234) | 21.8 km/h climb | Yes, besidearms |
| Decks and strips under the water level (Vikas Marg, Okhla, Bela) | frame | 2 (P2-204, 232) | open | Yes |
| **F. The driver and the checks themselves** | | | | |
| Slow climbs: 18, then 14, then 2 | the check read speed from a standing start | 3 (P2-192, 230, 231) | mended in P2-231 | Yes, and two road rounds went into it first |
| Terminal 3 underpass drives blocked | the drive generator | 2 (P2-192, 230) | proven in P2-231 spot | Yes |
| Grey drive stalls and memory growth | harness window hider and probe buffers | 3 (P2-200, 226, 228) | fixed | Yes |
| Reach walk read 170 to 350 km "outside", 463 stubs, sliver jumps | the walk's own rules | 2 (P2-193, 218) | fixed | Yes |
| Auto pilot legs +30% over the design | lane km 1.11x the design sketch; start, stop and turns add 1.16x | 1 (P2-194) | open | Design numbers and driver timing, not the join |
| 2,109 edge-layer points with no ground and no lane within 40 m get height 0 | edge layer (a 63.5-point raster in frameedges.ts dropped every other row and the last 6 m of each tile) | 1 (P2-241) | mended: 688 left, all backdrop strips outside the edge; gate FRAME-23.edge_leaks 0 | Yes, in frameedges.ts |

Per origin: A 4 classes, up to 4 rounds, 53% of seam pairs. B 2 classes, nearly all reach faults. C 4 classes, most blocked drives (26 of the 33 failed timed drives were on frame structures from design data), and the longest survivor (5 rounds). D 6 classes, up to 4 rounds. E 4 classes, up to 4 rounds. F 6 classes, 3-round survivors that were never road faults.

## Would baking the pilot through the frame pipeline end it?

It would end class A (4 classes, about 55% of seam pairs) and, with the direction rule, class B. It would not touch C, D, E or F, which hold the longest survivors and most blocked drives. The frame stage already runs the pilot's own lane model, solve and mesh code. The difference is the input (OSM graph against design pieces), a separate elevation solve and ground window, rail built only in the pilot, and tiles merged along the outline.

Cost (estimate): one core task at Fable level, about a working day: the pilot's 2D graph feeds the frame stage, rail infra moves into it, plots, vegetation and landmarks read the one bake, then the pilot chain runs again. A whole bake would take about 16 min (frame 344 s measured, plus the pilot's 646 s). Risk: heights the owner signed in the pilot move. The ground is held to within 0.2 m today, but the side by side rule alone moved pilot lanes by up to 1.57 m. The pilot shots need a fresh look after it.

## What M01 to M04 need

All four play inside the pilot (Chandni Chowk, the New Delhi station forecourt, CP, ITO), and none of them is at the join. They need: the pilot direction rule (CP reach faults at -85,-2815, -442,-2763 and 44,-2856; the CP chase the other way takes 6.1 min by a 5 km detour); the CP ramp seam (-55,-2845) and the Tilak island and nose seams (the M03 ITO pursuit); and an answer on M01. Its leg 1 had 29% of contacts off the road and took 2.5 min against 0.6, and its leg 2 runs 5.6 to 6.1 min against the 5 min budget (FINAL_MAP section 9, question 2, an owner choice). Mehmaanpur, NH-48, AIIMS and Terminal 3 do not matter for them.

## Recommendation

1. Do not re-plumb the bake before the owner drives. Keep the cap and the handover as decided.
2. Fix at the origin, not at the spot: the pilot direction rule (P2-218, already decided), the two wall rules (Tilak, CP), and Mehmaanpur plus the NH-48 foot redrawn in the road map, not mended in the bake.
3. Make the one bake part of P2-213. As written, P2-213 keeps the join for good ("the pilot's lane model inside", "the pilot lane graph is unchanged"), so every later rebake of the real city would bring class A back.
4. Before any fix round on a measured fault, prove the measurement on a plain fixture first, as auto_hill_speed did for the climbs.

Criterion notes: there is no score in this report, so criterion 6 does not apply. The proposed tasks are in the builder's summary for the orchestrator to add. There are no polish items.
