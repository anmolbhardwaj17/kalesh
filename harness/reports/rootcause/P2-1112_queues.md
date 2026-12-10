# P2-1130: why queued bodies stand 30 s and more in view on the space traffic ring

Read-only root cause before the third fix of the long stand class (decisions.md 2026-11-17), on main at 2e0080223
(P2-1129 merged: the safe line, the two-way width pass). Ring on the space ledger by query `traffic-space=on`
(HARNESS_QUERY), `--jobs 1`. A temporary probe (game/debug/qprobe_tmp.gd, called from traffic_space_ring.gd after())
printed, each wait graph step, every body standing 20 s or more (15 s in the soak) with its chain of wait graph edges to
the head, each member's request (path, cluster, by, why, time), its need (route spans, safe line, path start) and the
ledger's refusal, and the refuser history of every request (each change of who refuses it). Probe and scratch test are
removed again: `git diff -- game/` is empty. Probe source and logs are kept in this run's scratchpad (qprobe_tmp.gd,
frame2.log, ito4.log, soak2.log, scratch1.log, test_zz_p2_1130_scratch.gd).

## Short answer

The two long stands are two different faults, and neither is the approach stretch rule of attempt 2.

1. **Frame (auto 101, 36.9 s on f:s2067.1:3): a reservation that ends inside its junction.** The two frame junctions
   f:jf4962 and f:jf4963 are one cluster (`cluster()` names it f:jf4962.0:0). A through movement runs path
   f:jf4962.1:0, stub lane f:s1578.3:0 (5.24 m), stub lane f:s1579.3:0 (1.68 m), path f:jf4963.1:0. `last_path`
   only runs a reservation on across ONE lane between two paths (route index j+2), and only when that lane is shorter
   than the body plus its gap. Here there are two lanes and together they are longer than a car's exit room (6.92 m
   against 5.8 m), so the body is granted f:jf4962.1:0 alone, its exit room on the stubs, drives onto the stubs and asks
   for f:jf4963.1:0 with a fresh request time: the back of the cluster's queue. It then stands inside the junction box
   for 20 s and more while its body lies in the crossing stretch of path f:jf4963.7:0, so the head of the f:s1842.1:0
   queue (two-wheeler 69, the earliest request of that approach) is refused by it. That queue holds the f:s2067.2:3
   approach (lane to lane conflict), which holds the f:s2067.1:3 queue where 101 stands. Invariant W breaks from the
   inside: a body waiting for a path of its junction holds that junction's footprint.
2. **ITO (two-wheeler 132, 32.7 s on s6123.1:1): a body with no way on, held in sight.** Car 106 stands at the end of
   trunk link s1863.1:0 (10 m) because its only next, s1864.1:0, leads into a lane chain that ends after five pieces
   (s1864.1:0, s6115.8:0, s4594.1:0, s4595.1:0, which has no next). traffic_live.gd `next_of` looks only `DEPTH` 4
   pieces ahead (`_goes_on`), so the body was let onto s1863.1:0 and is now refused the next piece. traffic_space_ring.gd
   `think` marks it `endheld` (out of the wait graph) and `Live.lost(.., "end")` keeps an in-sight body standing for good.
   Its body is in the side stretch of s1863.2:0 (the merging lane beside), so auto 28 waits behind it by C and 132 behind
   28 by L. No junction request is anywhere in that chain.

The bus versus approach dead lock of attempt 2 was not reproduced on a made site in this run (see the last section);
the approach stretch rule that ended it is not the head of any stand over 20 s that this run saw.

## Runs read (pass or fail, numbers)

| Run | Result | Numbers |
|---|---|---|
| traffic_ring_frame, space on, probe, `--jobs 1` (load 3.1 before, 7.7 after, 12 cores) | FAIL | a body in view stood 36.9 s (101 auto on f:s2067.1:3, t 90); console errors 0; load time 7481 ms (warn 3000) |
| traffic_ring_frame again, probe with need and refusals (load 4.9 to 3.9) | FAIL | same: 36.9 s, 101 auto on f:s2067.1:3; console errors 0. Deterministic, no flake |
| traffic_ring_ito, space on, probe (load 3.9 to 3.2) | FAIL | a body in view stood 32.7 s (132 two_wheeler on s6123.1:1, t 90); console errors 0 |
| traffic_ring_ito again, probe with the next-piece tree (load 3.4 to 3.6) | FAIL | 32.7 s, same body; 16 console errors from a broken probe format string only (the probe, removed) |
| Quick soak (test_traffic_separation, KALESH_SOAK_SPACE=1, 3 seeds x 60 s), probe at 20 s (load 3.9 to 4.6) | PASS | CP: longest stand 20.1 s, taken out stuck 5, loops 0, tick 2.79 ms; ITO: 20.0 s, stuck 1, loops 0, tick 4.89 ms; frame: 20.1 s, stuck 2, loops 0, tick 6.46 ms |
| Same soak, probe at 15 s (load 3.1 to 5.0) | PASS | identical counts; 29 stands of 15 s printed with chains (below) |
| Scratch class test (made stub run site, 6 seeds), today's code (load 4 to 5) | FAIL | invariant W broken in 5 of 6 seeds (260 to 293 ticks each); the bus seed holds W (a bus's exit room covers the stubs, so its run is reserved whole) |
| Shots traffic_ring_frame_b, traffic_ring_ito_b (read at 1600 px) | read | chase view at the pin, no overlap, no debug overlay; the stood queues are not in these two frames (they stand at the junctions ahead and to the side) |

## Every body standing over 20 s, traffic_ring_frame (space on)

The scenario's in-view bar (clear ray, 120 m) named 101 at 36.9 s. The probe used the camera frustum and 120 m without
the ray, so it lists a superset; the waits are the last value printed (the run ends near t 128.5 with most still
standing). Chains at t 109.6 to 128.5:

| Body | Piece | Stood | Blocker chain to the head |
|---|---|---|---|
| 69 two-wheeler | f:s1842.1:0 | 20.2 (t 77.6, moved 78.6) | 69 -L-> 73 bus (same lane, at its line) -C-> 11 car on f:s2067.2:3 (moving 1.7 m/s) |
| 74 car, 77 two-wheeler | f:s1842.1:0 | 20.1 each (moved by 79.7) | L queue behind 69, head 73 moving |
| 101 auto | f:s2067.1:3 | 36.9 (scenario) | 101 -L-> 105 -C-> 95 (f:s2067.2:3) -C-> 74 (f:s1842.1:0) -L-> 69 -C-> 80 car on stub f:s1578.3:0 (req f:jf4963.1:0 by order behind 59, t 96.6) -order-> 59 (f:s1842.4:0) -L-> 53 moving out; from t 119.7: ... 69 -order/C-> 70 two-wheeler, granted f:jf4962.1:0, again stopping on stub f:s1578.3:0 (0.27 m/s at t 128.5) |
| 109 two-wheeler, 136 car, 132 car | f:s2067.1:3 | 35.1+, 30.2+, 25.2+ | L queue behind 101, same head |
| 105 two-wheeler | f:s2067.1:3 | 25.1+ | at its safe line for f:jf4962.2:0, refused C by 95's body on f:s2067.2:3 (side pair of the two approach lanes) |
| 95 two-wheeler | f:s2067.2:3 | 25.0+ | claim stops 5.6 m short of its safe line: its approach f:s2067.2:3 [219.0, 226.6] meets f:s1842.1:0 where 74 stands (lane to lane C) |
| 69 two-wheeler (second stand) | f:s1842.1:0 | 30.2+ | request f:jf4963.7:0 since t 89.1; refusers: order 80 (89.1), order 70 (94.5), C body 80 on the stub (96.6 to 119.7), order 70 (119.7), C body 70 (121.5 on) |
| 74, 77, 89, 92, 100, 110, 122 | f:s1842.1:0 | 20.1 to 25.2+ | L queue behind 69, same head |

Head class over the whole stand of 101: the wait graph calls every member `moving` (its chain ends at a body that
moves), so it never sees a loop or a dead lock. The head that matters is 69's junction request, refused for 32 s first by
80 and then by 70, each **a body standing on a stub lane inside its junction, waiting by order for the second path of
its run** (80 waited 23 s there: order behind 53 and 59 of f:s1842.4:0, requests from t 82.3). The rule that keeps the
head waiting: traffic_junction.gd `last_path` (run only across one lane, `route[j + 2]`, and only when `short_exit` of
that one lane) plus `reach()` giving the second path a new request time `now`; the ledger then refuses 69 by C at
f:jf4963.7:0 s 13.17 against f:s1578.3:0 (the probe's HIT).

Fair gap or fault: **fault**. 69 is never refused by a stream: its refusers are two bodies standing still inside the
junction (speed 0.0 for 20 s), and both were granted their first path before 69 by fair order (t under 89.1) but then
re-queued at the back for the second path. No tick of the stand had 69's need (48.7 m: f:jf4963.7:0 44.6 m plus exit)
free of a standing body. A request never served in order, held by an over-short reservation.

## Every body standing over 20 s, traffic_ring_ito (space on)

| Body | Piece | Stood | Blocker chain to the head |
|---|---|---|---|
| 132 two-wheeler | s6123.1:1 | 32.7 (scenario) | 132 -L-> 28 auto on s1863.2:0 -C-> 106 car on s1863.1:0 (no edge: `endheld`) |
| 28 auto | s1863.2:0 | 40.2+ (frustum, hidden from the clear ray) | -C-> 106 (side stretch of the two link lanes) |
| 8 car | s6123.1:0 | 20.1+ | L behind 132 |
| 106 car | s1863.1:0 | 50.1+ (frustum, hidden from the clear ray) | no blocker: endheld, its route is the one piece s1863.1:0 |

The probe's next-piece tree for 106: `s1863.1:0 (trunk_link 10 m) -> s1864.1:0 (trunk_link 67 m) -> s6115.8:0 (trunk
17 m) -> s4594.1:0 (trunk 18 m) -> s4595.1:0 (trunk 41 m) -> []`, every piece loaded, usable for a car and joined.
Head class: no way on (left out of the wait graph). The rule that keeps it: `_goes_on(.., DEPTH 4)` false for
s1864.1:0, so `next_of` returns "" and `think` holds the body (`endheld`); `Live.lost(.., "end")` keeps a body in sight
for good. A fault, not a gap wait: nothing will ever free it while the player looks. ITO passing before the last change
of attempt 2 was the draw of the run (the change shifts timings and so the ring's random picks), not that change: no
member of this chain holds or waits for a junction request.

## Quick soak, the three sites (probe at 15 s)

The soak cannot show a stand over 20 s: headless there is no camera, `t._in_sight` is false, so traffic_live.gd
`looked()` takes every body out at `stuck_s` (20 s). Its "longest stand" is capped at 20.0 to 20.1 s and the stands
show up only as "taken out stuck" (CP 5, ITO 1, frame 2). Chains of every stand of 15 s within the soak's sight point:

| Site, seed | Bodies | Head class and rule |
|---|---|---|
| CP 7 | 19 (s2605.4), 11 (s2463.5), 16 (s2462.4), 13 (s1124.1) | requests refused C by bodies moving on jn1191294765.5/.6 (a stream; fair gap wait); 16 is held C by 11's body at its line on the next approach (approach to approach conflict before 16's safe line) |
| CP 7 | 34 (s2462.6) | queued behind the player's car (foreign) |
| CP 8 | 2, 13, 19 (s2468.2:1); 1, 4 (s2462.4) | refused C by bodies moving on s2469.3, jn10246421063.1, jn10922054276.0 (stream; fair) |
| CP 9 | 35 (s2462.4) | -C-> 3 at its line on s2463.5 -C-> 28 moving on jn1191294765.6 (stream behind an approach conflict) |
| ITO 9 | 20 bus (s6120.7) | queued behind the player's auto (foreign); no lane change taken |
| Frame 8 | 26 (f:s1842.2), 29, 40 | behind the player's car (foreign) and C chains to it |
| Frame 8 | 4 (f:s1842.1), 7 (f:s1578.4 stub) | 7 stands on the stub inside the junction waiting by order (30 at f:s1842.4): **the frame fault** |
| Frame 9 | 4, 42, 31, 49, 9, 69 (f:s2067.1:3 and .2:3), 10, 36, 39, 48, 53, 73 (f:s1842.1) | head 33 on stub f:s1578.4:0 inside the junction -C-> 54 leaving: **the frame fault**; the two f:s2067 approach lanes hold each other in turn by C (a zip) |

## Invariant W, and where it breaks now

W (P2-1112_loops.md): a body waiting for a junction path holds no span in a conflict stretch whose other piece is in its
junction's footprint. The safe line keeps W for a body that waits on its approach. It does not cover a body that waits
**after** a granted path of a run: the reservation's exit room may end on a lane that is itself in the footprint (a stub
lane in a stretch of another path of the cluster), and `last_path` only extends a run when the next path follows after
exactly one short lane. Then the body's next request is made with its body already in the footprint: W is broken by
construction, and FCFS order cannot help because the request is new.

## The one class fix (the reservation)

**A reservation ends only where the body may stand to wait for its next path.** In traffic_junction.gd `last_path`,
after the path at j, walk the lane pieces that follow up to the next path on the route (any number, not only one); the
run goes on through that next path whenever the stretch from the path's end to that next path's safe line (`line_u`
raw, which already looks back over BACK_N lane pieces and reads the footprint of the next path's cluster) cannot hold
the body whole with its gap (`short_exit` of the summed length). A stub lane in a crossing stretch of the cluster's
paths has a safe line at or before its start, so its usable length is 0 and the run is reserved whole: path, stubs,
path and the exit room after the last, all or nothing, held in one request at its first time. `_end_u` and `_paths`
already take any j. Nothing changes in the wait graph, the ledger or the claim; the approach stretch rule of attempt 2
(need from the claim's front, `_clash(own, ..)`) stays, as it is what keeps the bus versus approach dead lock out.

Why it ends the class while W holds: a granted body then never stops between two paths of one run, so a body waiting at
a line is always on an approach before its safe line (W by the safe line) and never inside a footprint; the frame head
(69) is refused only by bodies that move through and leave. The ITO stand is not this class (below, its own task).

**The test that fails on any instance:** invariant W (`test_traffic_safe_line.gd w_breaks`) every tick on a made site
with the frame's shape: F1 -> P1 (10 m) -> S1 (5.24 m) -> S2 (1.68 m) -> P2 -> E1, a crossing path P3 over the stubs
(clusters: P1 alone; P2 and P3 together; S1 [1.7, 5.2] in a crossing stretch with P3 [17.9, 24.4], S2 with P3 [18.2,
24.5]), the exit after P2 held 6 s by a standing body, kinds car, auto, two-wheeler, bus per seed. Output on today's
code (scratch1.log):

```
seed 0 (car first): W broken 291 ticks (first t 1.17 1 on S1 [1.70,5.24] vs P3 [17.89,24.36] crossing; reqs 3: P3 by 1 C t 0.32, 1: P2 by 9 L t 1.17)
seed 1 (auto first): W broken 290 ticks
seed 2 (two_wheeler first): W broken 293 ticks
seed 3 (bus first): W broken 0 ticks
seed 4 (car first): W broken 271 ticks
seed 5 (auto first): W broken 260 ticks
FAIL test_zz_p2_1130_scratch: invariant W every tick (5 of 6 seeds broke it)
```

Body 3 asked for P3 first (t 0.32) and is refused by body 1, which asked for P2 later (t 1.17) while standing on S1: the
request never served in order, as at the frame. P2-1131 should add this site to test_traffic_safe_line.gd (the scratch
file is test_zz_p2_1130_scratch.gd in this run's scratchpad) and judge traffic_ring_frame with space on.

## Bus versus approach dead lock: not reproduced in this run

Attempt 2's last change (serve(): a request's need runs from its claim's front, and an earlier request whose need this
body stands in does not hold it by order) was made for a frame dead lock where a bus waiting at its safe line stood in a
car's approach to its own safe line. The frame run shows the shape without the lock (t 77.6: 69 -L-> 73 bus at its line
on f:s1842.1:0 -C-> 11 car on f:s2067.2:3, whose approach [219, 226.6] meets f:s1842.1:0 before its safe line). A made
site reproduction needs a copy of serve() with the old need line and the right arrival order; it did not fit the 90
minute box. Reading the code: with the P2-1111 exception (a request refused by a later request's body is not put on the
order list) the lock can only close when the bus is the earlier request or when one edge is a held follower's `_rest`;
P2-1131 must show it on a made site before it removes or changes that rule.

## Findings for tasks (the orchestrator adds them; this run edits no backlog)

1. (class, P2-1131, no new task) The run reservation across several lane pieces, above.
2. bug, world-runtime, priority 2: a ring body is let onto a lane chain with no way on and held there in sight for good
   (ITO s1863.1:0 into s1864.1:0 ... s4595.1:0, 50 s, its body blocking s1863.2:0). Acceptance: (a) `next_of` never
   picks a piece whose chain ends within the ring's route horizon, by a test on a made dead end five pieces deep; (b) a
   body held at a road's end in sight gives way within 20 s (rerouted at its line or taken out once out of sight), no
   body standing 20 s in view in traffic_ring_ito with space on at that site; (c) the lane graph check names
   s4595.1:0 (a trunk lane with no next inside the pilot) or the bake rule that cut it.
3. tooling, verify-and-harness-tooling, priority 2: the quick soak cannot see a stand over 20 s (headless, `_in_sight`
   false, Live takes every body out at stuck_s). Acceptance: the soak passes its sight point to Live's take-out (bodies
   within sight_m of `sight_at` are never taken out stuck), prints the longest stand over 20 s with its chain, and fails
   on one; on today's code the frame soak shows the stub stand.
4. One polish task (refine rows): (a) two approach lanes of one junction that conflict before their safe lines make
   long C chains across approaches (f:s2067.2:3 with f:s1842.1:0, CP s2462.4 with s2463.5) and the two f:s2067 lanes
   zip each other by C; (b) a bus queued 15 s behind the player's vehicle takes no lane change (ITO seed 9 bus 20, frame
   seed 8 car 26); (c) traffic_ring_frame load time 7.5 s over the 3 s warn.

## P2-1131: the class test before and after the fix

The scratch test went into game/tests/test_traffic_safe_line.gd as `test_a_run_through_stub_lanes_inside_a_junction_keeps_w`
(site `stub_run`). Before the fix (main at b83682fb2, `GODOT_TEST_ONLY=/test_traffic_safe_line`, load 2.8):

```
stub run seed 0 (car first): put true, W broken 291 ticks (first t 1.17 1 on S1 [1.70,5.24] vs P3 [17.89,24.36] crossing)
stub run seed 1 (auto first): put true, W broken 290 ticks
stub run seed 2 (two_wheeler first): put true, W broken 293 ticks
stub run seed 3 (bus first): put true, W broken 0 ticks
stub run seed 4 (car first): put true, W broken 271 ticks
stub run seed 5 (auto first): put true, W broken 260 ticks
FAIL test_traffic_safe_line test_a_run_through_stub_lanes_inside_a_junction_keeps_w (5 of 6 seeds broke it)
```

After (last_path across several lanes inside ROOM_M, Junction.tail_short in the ring's route look-ahead):

```
stub run seed 0..5: W broken 0 ticks, 0 ticks L or C broken, passed 2 of 2
PASS test_traffic_safe_line test_a_run_through_stub_lanes_inside_a_junction_keeps_w (3 checks)
PASS test_traffic_safe_line test_the_route_reaches_past_stub_lanes_to_the_next_path (6 checks)
```

## P2-1131 attempt 2: the early grant behind a clearing leader, and the earlier request's approach

Two changes in traffic_junction.gd (the grant and the claim; traffic_space.gd, the wait graph, traffic_guard.gd,
traffic_way.gd and traffic_sweep.gd untouched):

1. **Grant (`_clearing`).** A request whose whole reservation (run and exit room) is free but for bodies ahead of it on
   its own way (the same pieces from the leader's rear piece to the piece its exit room ends on) that already own the room
   to drive wholly past its exit room is granted as a follower; its rest is kept from later requests on its own pieces
   only (`ONE_PIECE`: a request from another approach along a shallow pair waits for it).
2. **Claim (`_cap`).** A body's safe line is held short of what the earlier requests of its junction still waiting need on
   its way in (by the ledger's pair compare, as safe_s). At the frame a two-wheeler (75, request t 68.8) at
   f:jf4962.0:0 was refused 50 s by C, by the bodies of later f:jf4963.7:0 requests standing in turn at their own line on
   f:s1842.1:0, whose last metres meet f:s2067.2:3 before both safe lines (the P2-1111 rule keeps those later requests
   out of the order list, so the stream never stopped).

Class test `test_traffic_safe_line.gd test_a_run_follows_its_leader_while_the_leader_clears` (shape C, three bodies the
same way through the run, a car on P3 asking after the second; bodies ask as far ahead as the ring does). Before
(attempt 1 code, load 3.3):

```
run queue seed 0 [car, car, car]: grants {1: 0.02, 3: 5.42, 2: 10.87, 4: 17.13} (follows 0), leader's rear 51.54 m past E1's start at the second grant, passed 4 of 4 by 29.1 s
run queue seed 2 [two_wheeler, car, auto]: ... passed 3 of 4 by 30.0 s
FAIL ... granted while the leader is still inside it (0 of 4 seeds); every body through in 30 s (1 of 4 seeds did not)
```

After:

```
run queue seed 0 [car, car, car]: grants {1: 0.02, 2: 4.00, 4: 7.95, 3: 12.77} (follows 2), leader's rear -15.93 m past E1's start at the second grant, W 0, L or C 0, passed 4 of 4 by 26.4 s
PASS test_traffic_safe_line test_a_run_follows_its_leader_while_the_leader_clears (3 checks)
```

The merge and split path tests of test_traffic_junction.gd now accept a body on its path whose missing exit room is held
only by a clearing leader (`_lacks_only_clearing`); both grant earlier (merge: car on its path 12.77 s, was 13.47; split:
grants 12.33 and 16.70 s, were 13.03 and 18.40).

Frame (traffic_ring_frame_space, --jobs 1): attempt 1 25.6 s; the grant alone 47.9 s (90 two-wheeler on f:s2067.2:3,
the starved approach above); grant and claim 23.7 s (67 two-wheeler on f:s1842.1:0). What is left is the junction's
capacity, not a held request: 67 (t 57.8) waits by order behind 70 and 74, two earlier run requests across its path, and
70 itself waited 42 s by order behind seven earlier crossing requests of the four approaches (25, 12, 57, 24, 57, 13,
42), each granted only when the one before has left the crossing, then by C on its exit room f:s1887.3:1 against a body
on the next lane f:s1887.4:1 (a side pair of the two Ring Road lanes past the junction). A grant behind bodies that own
room to leave a crossing stretch (tried: `_passing`) brought a wait graph dead lock and no gain (24 s), and was taken out.

## P2-1135: junction priority by road class (attempt 1, failed at the frame)

The rule (game/ai/traffic_junction.gd serve order, game/ai/traffic_jx_order.gd ranks, ring.json junction.cap_s 12):
requests served by approach rank (road class x 10 plus the lanes the same way on its strip), then by time; a request
that waited cap_s ranks top. Made four approach site (test_traffic_junction.gd test_rank_runs_the_main_road_in_platoons,
primary two lanes each way across a one lane tertiary, 120 s, seeds 0 to 5).

Before (old junction, both runs plain first come first served, load 3.0):

```
seed 0: fcfs 32.0 a minute; "by rank" 32.0 (x1.00), together 33 = 75 %, longest minor wait 10.6 s
seed 2: fcfs 17.0 a minute; "by rank" 17.0 (x1.00), together 12 = 50 %, longest minor wait 24.1 s
seed 5: fcfs 16.5 a minute; "by rank" 16.5 (x1.00), together 12 = 52 %, longest minor wait 23.2 s
FAIL ... granted together (0 of 6 seeds); minor wait under 20 s (4 of 6); 1.3 x throughput (0 of 6)
```

After (load 4.1): by rank 44.0 to 51.0 a minute against 16.5 to 32.0 (x1.39 to x2.74), 91 to 93 % of main grants
made while another main approach held one, longest minor wait 15.9 to 18.4 s (cap 12 + 8 = 20), W, L and C 0 ticks
broken; PASS (4 checks); six seeds 177 s.

Frame (traffic_ring_frame_space, --jobs 1, lockstep, 128.5 s of sim): every approach of the cluster f:jf4962.0:0 is
trunk, so the rule only ranks the Ring Road strip f:s1842 (4 lanes, rank 74) over the 2 lane f:s2067 (rank 72).

| approach | rank | asks/min | grants/min | longest granted wait s | waiting at end (oldest s) |
|---|---|---|---|---|---|
| cap 12 (the rule): worst stand 44.5 s (86 car_any on f:s1842.1:0) | | | | | |
| f:s1842.1:0 | 74 | 3.7 | 2.3 | 50.0 | 3 (18.0) |
| f:s1842.3:0 | 74 | 2.8 | 1.9 | 55.1 | 2 (38.1) |
| f:s1842.4:0 | 74 | 2.8 | 1.9 | 48.9 | 2 (46.7) |
| f:s2067.1:3 | 72 | 2.8 | 1.9 | 60.8 | 2 (50.2) |
| f:s2067.2:3 | 72 | 1.4 | 0.9 | 64.3 | 1 (12.1) |
| cap 0 (plain first come first served, the same build): worst stand 23.7 s (67 two_wheeler on f:s1842.1:0), as P2-1131 | | | | | |
| f:s1842.1:0 | 74 | 3.7 | 2.3 | 33.2 | 3 (53.8) |
| f:s1842.3:0 | 74 | 2.3 | 1.9 | 50.0 | 1 (12.4) |
| f:s1842.4:0 | 74 | 3.7 | 1.9 | 43.6 | 4 (48.7) |
| f:s2067.1:3 | 72 | 2.3 | 1.9 | 42.2 | 1 (8.3) |
| f:s2067.2:3 | 72 | 1.9 | 1.4 | 57.9 | 1 (38.5) |

The cluster grants about 9 a minute in both orders (8.9 by rank, 9.4 first come first served) against about 13.5 asks
a minute: it is saturated by the ring's density, and its movements cross each other within one class (the Ring Road's
own lanes weave through f:jf4962/63), so no order of service raises its capacity. Next step, from these numbers: ring
density near a saturated junction (put down fewer bodies upstream of a cluster whose asks exceed its grants), not
another junction rule.

## P2-1135 attempt 2: class only rank plus ring density near a saturated junction (failed at the frame)

Changes: rank by road class only (traffic_jx_order.gd rank_of: class x 10, a `_link` 5 under; no lane count), so the
frame's all-trunk approaches stay in plain time order; ring density (game/ai/traffic_jx_density.gd, ring.json
junction.density win_s 60, ratio 1.1, min_asks 4, wait_s 12, hold_s 20, up_m 160, keep 0): a cluster asked more than
1.1 times its grants over 60 s, or whose oldest request waited 12 s, holds new spawns on the lanes within 160 m
upstream of its approaches. Debug traffic('junctions') prints dense [{cluster, asksPerMin, grantsPerMin, on, held}] and,
per approach, what refuses its oldest request (oldestWhy, oldestBy, byInfo).

Frame (traffic_ring_frame_space, --jobs 1, four runs, load 3 to 7): worst stand in view 23.7 to 23.8 s (67 two_wheeler on
f:s1842.1:0, watch t 54), the same as first come first served without the limit; put down 181 in both; the limit held
34 spawns on 5 lanes. Per approach at 128.5 s (rank 70, all trunk): f:s1842.1:0 asks 3.3/min grants 2.3, f:s1842.4:0
3.7/1.9, f:s2067.1:3 2.8/1.9, f:s2067.2:3 1.9/1.4, f:s1842.3:0 2.3/1.9; the cluster's last 60 s: 0 asks, 0 grants.

The numbers say the cluster is not saturated by density: it stalls. Body 90 (two_wheeler) was granted the run
f:jf4962.0:0 + f:jf4963.0:0 at 67 s and at 128.4 s still stands at u 10.1 m on f:jf4962.0:0 (route f:jf4962.0:0,
f:s1578.4:0, f:s1579.4:0, f:jf4963.0:0, f:s1887.4:0, f:s1887.4:1; claim front 48.8 m, so it has room), its speed field
8.43 m/s and wait 0, looked at 128.4 s, not dead, in the agents. A body that reports a cruise speed but never advances is
never "stopped": the wait graph does not class it, stuck_s never counts, junctionMaxS (speed under STAND_V) misses it.
Every oldest request of the cluster is refused C by it (or by order behind one that is), for 61 s. Attempt 1's "9
grants a minute against 13.5 asks" was this stall averaged in. Next step: the read-only root cause of body 90 (why
Space.move or traffic.gd _go leaves u still while speed stays 8.43: a rear or front bound, or _go skipping it), then a
fix with a test that fails on any body granted a junction run whose u does not advance for N s while its speed is over
STAND_V. Density stays a lever for later, judged only once the stall is gone.

## P2-1136: root cause of "a granted ring body whose speed reads moving never advances" (read only)

**Short answer: there is no such body. Body 90 was not granted at 67 s; it asked at 67.02 s and was granted at 124.92 s,
3.5 s before the run ends. At 128.4 s it is driving into f:jf4962.0:0 at 8.43 m/s, as its speed says.** The misread
is one field: debug traffic('junctions') byInfo `heldAt` prints `held[o].t`, and the held record copies the request's
time into `t` (game/ai/traffic_junction.gd line 393, `held[o] = {..., "t": q.t, ...}`, read by game/debug/route_probe.gd
`"heldAt": snappedf(float(ls.jn.held[by].t), 0.1)`). `heldAt` is the ask time, not the grant time. With that, "granted
at 67 s and still at u 10.1 m at 128.4 s" became "stalled 61 s". The suspected lines do not keep any body still:
Space.move (game/ai/traffic_space.gd lines 320-321, the front bound `u + hl + E_M > front + 1e-5` and the rear bound
`u - hl - E_M < rear - 1e-5`) refused 0 moves in the whole run, and traffic_space_ring.gd go (lines 325-330: speed
clamped to `room_c / dt`, then `sp.move(o, step)`) moved every body whose speed read over STAND_V on every tick it ran.
The frame's 23.7 s stand is a queue at its junction line (body 67, see below), the saturation P2-1135 attempt 1 measured.

Method: probes in traffic_space_ring.gd (after: a row a second for every agent and a stall detector; go: the bounds and
the result of each move), three runs of traffic_ring_frame_space (--jobs 1, lockstep, real inputs: the handbrake on),
then removed (patch kept at harness/reports/rootcause/P2-1136/p2_1136_probe.patch; `git diff game/` empty). A fourth run
on clean code gives the same numbers (the run is deterministic: body 90 asks at 67.02 and is granted at 124.92 in all).

### Runs read (pass or fail, numbers)

| run | code | result | stand in view | body 90 at the end | evidence |
|---|---|---|---|---|---|
| 1 | probe v1 (granted bodies only, 25 s) | pass (scenario ok) | 23.7 s, 67 two_wheeler on f:s1842.1:0, t 54 | piece f:jf4962.0:0, u 12.0, speed 8.43, wait 0, heldAt 67 | harness/reports/latest.json of that run (overwritten) |
| 2 | probe v2 (every agent, cluster bodies traced) | pass | 23.7 s, same | granted 124.92 (asked 67.02) | probe_stall.json (cl["90"]) |
| 3 | probe v3 (counters every tick) | pass | 23.7 s, same | same | harness/reports/rootcause/P2-1136/probe_stall_run3.json |
| 4 | clean (commit 015d5ba87, `git diff game/` empty) | pass, 140.8 s | 23.7 s, same | u 11.7, speed 8.43, heldAt 67 | harness/reports/latest.json, shots below |

Run 3 counters over 7,619 ticks (128 s of sim), every agent every tick:

| what | count |
|---|---|
| agent ticks | 416,181 |
| agent ticks with speed over STAND_V (0.3 m/s) | 340,351 |
| of those, the body granted a junction reservation | 23,179 |
| near ticks with speed over STAND_V where a.dist (what Space.move moved) did not change | **0** |
| far 16-tick windows with speed over STAND_V and no change (far bodies step every FAR_EVERY 8 ticks) | **0** |
| Space.move refusals (go line 328 returning false) | **0** |
| bodies with speed over STAND_V for 3 s that moved under 0.05 m (the stall detector, every agent, 1 s rows) | **0** |

### Body 90, per second (run 2; u in route metres, front and rear the bounds Space.move checks)

From its ask to its grant it stands or creeps at its line on f:s2067.2:3 (the lane ends at 224.55 m of its route):

```
 t s   piece         u        front    rear     speed  wait   request (why/by)        wait graph edge
 67   f:s2067.2:3   200.46   214.19   198.25   8.43   0      -                       []
 68   f:s2067.2:3   206.52   214.32   204.73   4.11   0      order/13 (asked 67.02)  []
 75   f:s2067.2:3   211.96   214.38   210.59   0.00   1.13   order/70                [body, 75, L]
 80   f:s2067.2:3   211.96   214.38   210.59   0.00   6.13   order/67                [body, 75, L]
 81-86 creeps 0.8 m as body 75 ahead is granted (wait back to 0)
 98   f:s2067.2:3   212.74   215.16   211.37   0.00  11.88   order/54                [body, 75, L]
 99-109 creeps to 222.13 (its line) behind 75
 117  f:s2067.2:3   222.13   224.55   220.76   0.00   8.33   order/48                [queue, 48, order]
 124  f:s2067.2:3   222.13   224.55   220.76   0.00  15.33   C/48                    [body, 48, C]
 125  granted 124.92: front 224.55 -> 275.41, speed 0.22, go moved it, move ok
 126  f:s2067.2:3   223.68   275.41   222.03   2.82   0
 127  f:jf4962.0:0  227.82   275.41   225.91   5.42   0      (on the path, s 1.18)
 128  f:jf4962.0:0    7.92    48.77     5.76   8.02   0      (release cut the route: u now from the path's start)
```

Its route was waited behind by order (earlier requests of other approaches whose need it crosses) for 50 s and refused
C by body 48's crossing for 7 s more. The scenario's end (128.5 s) is 3.6 s after its grant, so body 90 has no 20 s
after its grant. The same run granted earlier: body 11 (car_any), the same run f:jf4962.0:0 + f:jf4963.0:0, asked
27.83 s, granted 50.92 s; per second from its grant (go called 60 times a second near the player, 7 or 8 far; move ok
every tick):

```
 t s  piece          s       u       front    rear    speed  wait  go calls that second (every move ok)
 51   f:s2067.2:3   221.21  221.21  277.25   218.91  0.17   0     60 of 60 (granted: front 224.55 -> 277.25)
 52   f:s2067.2:3   222.40  222.40  277.25   219.93  2.17   0     60
 53   f:s2067.2:3   225.58  225.58  277.25   222.94  4.17   0     60
 54   f:jf4962.0:0    4.13    4.13   50.62     1.33  6.17   0     60
 55   f:jf4962.0:0   11.31   11.31   50.62     8.34  8.17   0     60
 56   f:s1579.4:0     1.42    6.66   36.79     3.53 10.00   0     60
 57   f:jf4963.0:0    9.73    9.73   37.80     6.61 10.00   0     60
 58   f:jf4963.0:0   19.73   19.73  115.76    16.61 10.00   0     60
 59   f:s1887.4:1     2.43    6.06   92.08     2.93 10.00   0     60
 60   f:s1887.4:1    12.10   12.10   88.45     7.13 10.00   0     30 (far from here: 7 or 8 a second, long steps)
 61   f:jf4853.5:0    1.46   22.76   88.45    17.80 10.00   0     8
 62-68 10 m/s on f:jf4853.5:0 and f:s1888.4:0, u up 10 m a second, front over u + hl + E_M every row
```

The worst stand in view, body 67 (two_wheeler) on f:s1842.1:0: asked 57.8 s, stood at its line from 67.9 s with wait
counting (speed 0, wait graph edge [queue, 70, order] then [queue, 74, order], then [body, 74, C]), granted 90.98 s:
about 24 s standing (the scenario samples it at 23.7 s), an honest queue the graph sees. Bodies 70 and 74 ahead of it asked at 37.75 s and 50.08 s.

The cluster f:jf4962/63 over the run (grant time, body, ask time, wait): 17.9 (18, 0.0), 18.9 (2, 0.0), 24.6 (6, 3.7),
32.0 (9, 7.8), 37.2 (25, 12.6), 42.6 (12, 16.6), 50.9 (11, 23.1), 55.9 (24, 23.0), 59.3 (57, 31.1), 64.4 (13, 33.0),
72.0 (42, 39.6), 79.9 (70, 42.2), 86.0 (74, 35.9), 91.0 (67, 33.2), 94.0 (54, 32.4), 95.8 (86, 23.3), 101.7 (75, 40.4),
109.3 (39, 43.6), 117.1 (48, 50.0), 124.9 (90, 57.9). Twenty grants in 107 s (11.2 a minute), almost always one at a
time, 5 to 8 s apart, each from a standstill at the line; the wait for a grant climbs from 0 to 58 s. This is
saturation by serial service, as P2-1135 attempt 1 measured (about 9 grants against 13.5 asks a minute), not a stall.

### The scratch site test (acceptance 2)

Scratch test (never in game/tests; run by copying it in with a temporary SUITES line, both removed after):
/private/tmp/claude-501/-Users-apple-Desktop-code-kalesh/703eebd3-1f48-4808-aab4-2189271548ad/scratchpad/test_zz_p2_1136_scratch.gd
(copy: harness/reports/rootcause/P2-1136/test_zz_p2_1136_scratch.gd). The frame run on a made site: F1 (40 m) -> P1
(path 10 m) -> S1 (5.24 m) -> S2 (1.68 m) -> P2 (path 10.08 m) -> E1 (120 m), a crossing F3 -> P3 -> E3 over the stubs.
The real traffic node on the ledger (live ring, space on, the table built at once), real think and go, the ring's own
puts taken out; body A (two_wheeler, car_any, auto, bus over six seeds) on F1 asks the run, a car behind it, body B on
F3. The check: no body whose speed reads over STAND_V moves (a.dist) under 0.05 m in 3 s. Output on today's code
(full: harness/reports/rootcause/P2-1136/scratch_test_output.txt):

```
seed 3 (A two_wheeler on F1 at 22 m, B car_any on F3 at 30 m): A granted the run at 0.03 s, ticks over STAND_V 4588 (granted 1063), longest window not advancing 0.00 s, stalls 0
   3.0 s  P1  s 6.47  u 6.47  speed 8.50  wait 0.00  front 31.06  rear 5.10  body front 7.70  go moved it 60 of 60 ticks
   4.0 s  S1  s 4.97  u 4.97  speed 8.50  wait 0.00  front 27.43  rear 3.60  body front 6.20  go moved it 60 of 60 ticks
   5.0 s  P2  s 6.55  u 6.55  speed 8.50  wait 0.00  front 29.01  rear 5.18  body front 7.78  go moved it 60 of 60 ticks
seed 4 (A car_any, B bus): granted 0.03 s, 4593 ticks over STAND_V (1323 granted), longest window not advancing 0.00 s, stalls 0
seed 5 (A auto, B two_wheeler): granted 0.13 s, 4877 (1093), 0.00 s, stalls 0
seed 6 (A bus, B car_any): granted 0.03 s, 4999 (1157), 0.00 s, stalls 0
seed 7 (A two_wheeler, B bus): granted 0.03 s, 4481 (1233), 0.00 s, stalls 0
seed 8 (A car_any, B car_any): granted 0.03 s, 4440 (1047), 0.00 s, stalls 0
PASS test_zz_p2_1136_scratch test_a_granted_run_body_whose_speed_reads_moving_advances (7 checks)
```

**It does not reproduce: the test passes on today's code.** Every granted body through the two-path run moved on every
tick for its whole 20 s trace (60 of 60 ticks a second), its body front always under its claim front. There is no
failing output to show because there is no stall to fail on. A stays granted at once in these seeds (its claim reaches
the line before B asks); the wait-then-grant case is body 11 and body 90 on the frame above.

### The class check and fix proposed (acceptance 3), and the readers that would miss such a body

One class fix, in the go path (game/ai/traffic_space_ring.gd go): the speed field is what Space.move moved, never a
wish. After the move, `a.speed = moved / dt` (moved 0 on a refusal or a skip, as line 330 already does for a refusal).
Then "speed over STAND_V and u still" cannot exist by construction, whatever a future bound or skip does. With it, the
check: an invariant A ("a body that reads moving advances") in the ring's audit, kept each tick in after(): per body
the sim time and a.dist when its speed last read under STAND_V; any body whose speed read over STAND_V for 3 s while
a.dist moved under 0.05 m counts audit.space.stall (+ a list of id, piece, u, speed, front, rear). Fails in the soak
(test_traffic_separation.gd, every site and seed) and in traffic_ring.js (stall 0), so it fails on any instance in any
place, not on the frame alone. Today it counts 0 (frame run 3 above, six scratch seeds).

Every reader of the speed (or the wait it drives) that would miss such a body, if one ever existed:

| reader | where | what it reads | misses it because |
|---|---|---|---|
| wait graph (stopped list) | game/ai/traffic_space_ring.gd after(), line 136 | `float(a.wait) <= 0.0` skips the body | a.wait grows only when speed < 0.05 and want < 0.05 (go line 326): a body reading 8 m/s has wait 0 |
| stuck_s take-out | game/ai/traffic_live.gd looked(), line 257 | `a.wait > cfg().stuck_s` | same wait, 0 |
| junctionMaxS (junction watch) | game/ai/traffic_live.gd step(), line 231 | path piece and `a.speed < STAND_V` | speed reads over STAND_V |
| stand in view and rolling (traffic('view')) | game/debug/life_probe.gd in_view, lines 120-123 | rolling: `a.speed > 0.5`; standMaxS: a.wait | counted as rolling, stand 0 |
| the quick soak | game/tests/test_traffic_separation.gd _soak, lines 163-164 | waitMax and the STAND_S dead lock from a.wait; on the ledger the wait graph's counts | wait 0, and the graph never lists it |
| junction byInfo (debug traffic('junctions')) | game/debug/route_probe.gd | speed, wait, heldAt | speed and wait as above; heldAt is the ask time (the misread of this task) |

### Frames, zones and objects read (acceptance 4: the reader is the orchestrator's, not this builder)

| item | pass or fail | evidence |
|---|---|---|
| traffic_ring_frame_space, clean run 4 | pass (the scenario's own checks: overlaps 0, dead locks 0, no blocker 0, junctionMaxS 0.27, stand 23.7 under standS 25) | harness/reports/latest.json; median moving in view 10 (1 to 19), in view 23 (max 28), put down 179 |
| shot traffic_ring_frame_space_a (mid watch) | pass: the player's car stands in lane 2, traffic in view ahead on the Ring Road and the flyover side, no bodies inside each other, HUD off the player | harness/reports/rootcause/P2-1136/traffic_ring_frame_space_a.png (1600 px) |
| shot traffic_ring_frame_space_b (end) | pass: an auto, two scooters and cars pass on the right lanes, rest on the road, nothing floating or overlapping | harness/reports/rootcause/P2-1136/traffic_ring_frame_space_b.png (1600 px) |
| body 90 (two_wheeler), "stalled" | fail of the premise: it was waiting, then moving | asked 67.02, granted 124.92, 8.43 m/s at 128.4 (run 2, 3, 4) |
| body 11 (car_any), the same run granted | pass: advanced every tick for 17 s after its grant | per second trace above |
| body 67 (two_wheeler), the worst stand in view | pass as a queue (the wait graph sees it: edge queue then body C) | about 24 s at its line, asked 57.8, granted 90.98 |
| the cluster f:jf4962/63 | fail at capacity (not a stall) | 20 grants in 107 s, one at a time, waits up to 57.9 s |
| invariant A (speed over STAND_V and no advance for 3 s), every agent | pass: 0 | run 3 counters, 340,351 ticks |
| Space.move refusals | pass: 0 | run 3 counters |
| scratch site test, six seeds | pass (does not reproduce) | scratch_test_output.txt |

Cost with the load (judged only in the window): run 4 traffic tick 7.17 ms (max 45.0), frame p50 16.3 ms, p95 22.8 ms,
805 draw calls, load 4.8 then 4.1 on 12 cores, boot 6.9 s to load (the parked window on a loaded machine).

### What P2-1137 should be now, and the findings for tasks

P2-1137 (already planned as "the stall fix") has no stall to fix. It should take the class fix and check above (speed
is what the move moved; invariant A counted in audit.space and failed in the soak and traffic_ring.js), which costs
little and closes the class for good, and the frame's standS goes back to 20 only once the cluster's capacity is fixed
(below), not by P2-1137.

Findings for tasks (the orchestrator adds them; this run edits no backlog):

1. **bug, world lane: the junction's held record and the debug hook name the ask time as the grant time.** The misread
   that cost P2-1135 attempt 2 and this task. Acceptance: (1) traffic_junction.gd held records keep the grant time
   apart from the ask time, and traffic('junctions') byInfo prints both (reqT, grantT), with a unit test that a
   request asked at t1 and granted at t2 reads reqT t1 and grantT t2; (2) at traffic_ring_frame_space the printed
   byInfo of body 90 reads reqT 67.0 and grantT 124.9.
2. **feature (traffic foundation), world lane: the frame cluster f:jf4962/63 serves one movement at a time.** Twenty
   grants in 107 s, each from a standstill at the line, 5 to 8 s apart; the wait for a grant climbs to 58 s. Acceptance:
   (1) a made site test of the cluster's movements (two runs and three single paths into s1887, as at the frame) prints
   which pairs the ledger lets run together and the grants a minute, and fails while two movements that do not cross
   (same-way merges into different exit lanes) are never granted at once; (2) at traffic_ring_frame_space the cluster
   grants at least 1.3 times as many a minute as now (11.2) and the longest wait for a grant is under 30 s, overlaps 0,
   dead locks 0.
3. **bug, world lane: the stand checks read the longest unbroken stand, not the time in a queue.** a.wait goes back to
   0 whenever a body creeps (body 90 queued 58 s; its wait never read over 15.3 s), so standS and stuck_s undercount a
   queue. Acceptance: (1) traffic('view') and traffic_ring.js print and judge, for bodies in view, the age of their
   junction request (now minus its ask time) beside the stand; (2) the soak prints the longest request age per site;
   (3) test: a body that creeps 0.5 m every 5 s for 40 s at a line reads a request age of 40 s.

Polish (one task, verify and harness tooling): the junctions hook's `u` and `front` are route metres whose zero moves
when release cuts the route (body 90: u 227.8 then 7.9 one second later), so print piece and s beside them; the
life_probe `rolling` counts speed over 0.5 m/s as moving without checking that the body moved; name both in
GAME_HOOKS.md.

### P2-1136 independent reader (Sonnet, not the builder, 2026-12-11)
- Code: confirmed. traffic_junction.gd stores `"t": q.t` (the request time) in `held`, and route_probe.gd `heldAt` reads it. No grant time is stored. Pass.
- Trace: supports "granted 124.92 s, moving after" (speed 0.22, 2.82, 5.42, 8.02 m/s after the grant). The u values differ between rows because the route origin moves when the body leaves pieces behind (already in the polish note). Pass.
- Shots traffic_ring_frame_space_a.png and _b.png: traffic on separate lanes, no bodies inside each other, HUD in its corners and off the player, no debug overlay. Pass, both.
- Gaps (carried to the replan): the scratch site never makes a wait-then-grant case; body 90 has only 3.6 s after its grant in the run (body 11 covers a longer post-grant run); "saturation" is shown as a grant rate, not as the junction's capacity ceiling.
- Verdict: "no stall, a queue plus a mislabelled field" is supported.
