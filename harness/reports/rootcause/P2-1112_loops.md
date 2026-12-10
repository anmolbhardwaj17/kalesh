# P2-1126: why the space ring forms wait loops the wait graph cannot clear

Read-only root cause before P2-1112 attempt 2 (decisions.md 2026-11-17). Branch task/P2-1112-space-soak-default at
59328a551, the ring on the space ledger (KALESH_SOAK_SPACE=1). Evidence: the quick soak of
game/tests/test_traffic_separation.gd (3 seeds x 60 s, seeds 7, 8, 9) at CP and the frame, with a temporary probe that
printed every loop of the wait graph when it formed and at 5 s and 15 s (each member's piece, s, route, edge, request,
reservation, room and the conflict entries under its body), every body standing 15 s, and the geometry of the pieces
involved. A scratch made-graph test shows the proposed property test failing on today's code. Probe and scratch test
are removed again: `git diff -- game/` is empty.

## Short answer

Every loop seen has one member that **waits at a junction line while holding space a reservation of that same
junction needs** (its body, or its claim up to the line, lies in a conflict stretch of another path of the cluster or of
that path's exit room). traffic_junction.gd assumes the opposite ("A waiting body holds nothing in the junction ... so
no loop of waits forms inside a junction"). The assumption breaks because the conflict table makes a junction wider than
its paths: approach lane ends and stub lanes sit in side and crossing stretches of the paths, and on a two-way road the
whole inbound lane is one whole-stretch side pair with the outbound lane (the exit room of the opposite turn).

The wait graph cannot clear such a loop because its breaking rule only takes back what lies ahead of the last
arrival: `_give_up` cuts the claim to the body's front and drops the request. A body span is never given up, so when
the space in the way is a body (CP) nothing changes; when it is a claim to the line (frame), the next look
(`Junction.reach` -> `Space.reach` to the line) takes it straight back, since nothing marks it as yielded.
`other_way` finds no free other way on at these lines, so after LOOP_S the loop is taken out (out of sight) or counted
as a dead lock and left standing (in sight). That is where the 21 to 22 s stands come from.

## Runs read (pass or fail, numbers)

| Run | Result | Numbers |
|---|---|---|
| CP quick soak, space ring, probe on (load 3.6 then 3.7 on 12 cores) | FAIL | overlaps 0; loops 2 (seed 7 [31, 37] in sight, stood to the end: dead lock 1; seed 8 [15, 35] out of sight, taken out); stops with no blocker 0; longest junction path stand 22.4 s (seed 9 jn249782337.0:1); tick 2.44 to 2.52 ms; 31 to 32 s wall |
| Frame quick soak, space ring, probe on (load 4.0 then 5.5) | FAIL | overlaps 0; loops 4 (seed 7 [59, 48] and [59, 43, 37] dissolved under 5 s; seed 8 [7, 30] and seed 9 [32, 33] in sight: dead locks 2); longest junction path stand 21.1 s (seed 9 f:jf4963.4:0, class loop); tick 6.07 to 6.29 ms; 70 to 72 s wall |
| Geometry probe of the loop pieces (CP and frame) | read | widths, corridors, line gaps below |
| Scratch property test on a made head-on site, 12 seeds x 30 s (load 3.6) | FAIL | invariant W broken in 12 of 12 seeds (1421 to 1551 ticks each); a loop stood 21.0 to 23.2 s in 12 of 12; both bodies passed in 0 of 12 |
| Both soaks run twice (probe, then probe plus W check) | same | identical loop members and times: the soak is deterministic, no flake |

Logs: the scratchpad of this run (cp_before.log, frame_before.log, cp_inner_w.log, frame_ring_w.log, geo_cp.log,
geo_frame.log, scratch_before.log); the rows that matter are quoted below.

## Loop shapes

### Shape A: head-on through a junction of two two-way roads (CP)

Seed 7, t 44.25, jn10246421063 (cluster jn10246421063.0:0), stood from 44.4 s to the end (dead lock, in sight):

- 31 car on s2469.3:0 (inbound, 109.7 m), body [104.01, 108.63], claim to the line 109.68, wants path
  jn10246421063.5:0 -> s2468.3:0. Edge `body 37 C`: refused at jn10246421063.5:0 s 15.42 (pair with s2468.2:1).
- 37 auto on s2468.2:1 (inbound, 15.9 m), body [11.60, 14.83], claim to the line 15.88, wants path
  jn10246421063.1:0 -> s2469.2:0. Edge `body 31 C`: refused at jn10246421063.1:0 s 14.92 (pair with s2469.3:0).

Seed 8, t 22.92, jn249782331, same shape on the other end of s2469 (taken out after 5 s, out of sight): 15 bus on
s2469.2:0 [93.37, 106.93] wants jn249782331.1:0 -> s2473.2:0, refused at s 20.77 by 35 (pair with s2473.3:0); 35 car
on s2473.3:0 [100.37, 104.96] wants jn249782331.3:0 -> s2469.3:0, refused at s 20.67 by 15 (pair with s2469.2:0).

The pairs (geometry probe):

| Pair | Kind | Stretches | Line gap | Corridors (sum) |
|---|---|---|---|---|
| s2469.3:0 / s2469.2:0 | side, opposite | [0, 109.68] / [0, 107.97] | 3.20 m all along | 1.88 + 1.89 = 3.77 |
| s2468.2:1 / s2468.3:0 | side, opposite | [0, 15.88] / [0, 16.13] | 3.19 to 3.20 m | 1.75 + 1.75 = 3.50 |
| s2473.3:0 / s2473.2:0 | side, opposite | [0, 106.01] / [0, 104.57] | 3.19 to 3.21 m | 1.86 + 1.88 = 3.74 |
| s2469.3:0 / jn10246421063.1:0 | side | [108.27, 109.68] / [14.92, 16.28] | 3.20 to 3.50 m | 3.60 |
| s2468.2:1 / jn10246421063.5:0 | side | [14.86, 15.88] / [15.42, 16.48] | 3.20 to 3.37 m | 3.47 |

Every lane is 3.20 m wide and its opposite lane's line is 3.20 m away: a normal two-way road. The corridor is the half
width (1.6) plus the 13 m bus's bend overhang (cov 0.15 to 0.29), so the corridors overlap by 0.4 to 0.57 m and the
table marks the two lanes a `side` pair over their whole length. Follow.pair returns {} for opposite headings (dot under
SIDE_C), so Space.blocker compares them whole-stretch (`_in_stretch`): a body anywhere on s2469.3 holds all of s2469.2.

**The rule that forms it.** traffic_space.gd `blocker()` -> `_in_stretch()` whole-stretch on an opposite-way side pair,
read by traffic_junction.gd `serve()`: the grant needs the exit room (2 x (hl + E_M) + GAP_M) on the outbound lane, and
the oncoming body waiting at its own line on the inbound twin holds that whole lane. Each body entered its inbound lane
legally (nobody was on the twin then), and each now holds the other's exit. FCFS order cannot help: whichever is first
is refused by the other's body. The P2-1111 exception in `serve()` (a request refused by a later request's body is not
put on the order list) only stops the order edge from being added; the two body edges stay.

### Shape B: a held follower against a waiting body's claim at a merge (frame)

Seed 9, t 26.92, junction cluster f:jf4962.0:0 (merge of f:jf4963.4:0 and f:jf4963.0:0 into f:s1887.4:0), stood to the
end (dead lock, in sight; 32 stood 21.1 s on the path). Seed 8 [7, 30] is the same place and shape.

- 32 two-wheeler on path f:jf4963.4:0, reservation held as a follower (`follow: true`), claim front 17.33. Edge
  `body 33 C`: refused at f:jf4963.4:0 s 17.33 by the pair with f:s1579.4:0 (side, same way, shallow).
- 33 two-wheeler on f:s1578.4:0 / f:s1579.4:0 (stub lanes 5.24 m and 1.68 m inside the junction box), body front 0.64 on
  s1579.4, claim to its line 1.68. Request for f:jf4963.0:0, edge `queue 32 order`: 32's remaining need (a follower's
  `_rest`) is kept from later requests as an earlier request's.

The pair: f:jf4963.4:0 [17.33, 19.64] / f:s1579.4:0 [1.18, 1.68], line gap 3.73 to 3.9 m, corridors 2.25 + 1.75 = 4.00
(the path's bus overhang is 0.50). 33's body ends at 0.64, so only its claim to the line (0.64 to 1.68) is in the
stretch; along the pair 33 is ahead, so the one-way follow margin (traffic_follow.gd hit) stops 32 behind it.

**The rule that forms it.** traffic_junction.gd `reach()` stops a waiting body's claim at the path's start (the lane
end), and that lane end lies in a conflict stretch of another path of the same cluster; `serve()` keeps a held
follower's rest as an earlier request (order edge 33 -> 32) while 32's claim is refused by 33's claim (C edge 32 -> 33).
The wait graph's yield (`_give_up(33)`: cut to its front) is undone at 33's next look, which claims to its line again.

### Shape B transients (frame, seed 7; dissolved under 5 s, counted as loops)

- [59, 48], t 37.32: 59 at its line on f:s1579.3:0 (body [0, 0.61]) in the shallow side stretch [0.58, 1.66] of path
  f:jf4963.5:0 [18.23, 21.67]; 48, a held follower on f:jf4963.5:0, refused there at s 18.23 by 59; 59 waits by order
  behind 48. The same rule as shape B, cleared when 59's stale order edge went.
- [59, 43, 37], t 41.85: 59 -> 43 (order), 43 on f:s1842.4:0 -> 37 (shallow side pair with f:s1842.3:0, the lane beside),
  37 at its line on f:s1842.3:0 [196.77, 200.28] in the side stretch [197.55, 200.28] of path f:jf4963.4:0 [0, 2.67],
  refused by 59 at f:jf4963.5:0 s 18.53. Again a waiting body at its line in a stretch of a path of its own cluster.

### Not a loop: a body inside a split junction path holding nothing (CP, finding 2)

Seed 9: 23 two-wheeler stood 22.4 s on jn249782337.0:1 with no request and no reservation, route
[jn249782337.0:1, s2468.2:0], edge `body 32/39 C`, class moving (the oncoming stream on s2468.3 moves on; the whole-lane
opposite pair of shape A keeps it out of s2468.2 until that lane is empty). The path is baked as two pieces with no lane
between (jn249782337.0:0 then .0:1): `last_path` chains path, short lane, path but not path, path, so `_end_u` put the
exit room on the second path piece; when the rear left .0:0, `_tidy` dropped the reservation. This is a separate hole in
the reservation, now task P2-1127.

## Invariant W, and why it covers every shape

**W: a body waiting at a junction line (a request not granted) holds no span, body or claim, in a conflict stretch
(whole-stretch or shallow) whose other piece is in its junction's footprint: a path of the cluster (whole), or the exit
room after one (the first BODY_L + 2 E_M + GAP_M of the piece after it).**

In the soaks every loop that stood 5 s had a member breaking W at that moment (CP seed 7: 31 on s2469.3 [104.01, 109.68]
vs jn10246421063.1:0 [14.92, 16.28] side, 37 on s2468.2:1 [11.60, 15.88] vs jn10246421063.5:0 [15.42, 16.48] side;
frame seed 8: 7 on f:s1578.4:0 and f:s1579.4:0 vs f:jf4963.0/.4/.5/.6/.7; frame seed 9: 33 on f:s1579.4:0 [0, 1.68] vs
f:jf4963.4:0 [17.33, 19.64]; CP seed 8: 15 on s2469.2:0 vs jn249782331.2/.3/.5). W also breaks without a loop at many
lines (CP 15 to 24 waiting bodies at a time): the fix moves many stop points back, not only the looping ones.

Why W removes the class: with W, a request never waits on a body that waits at a line of the same junction (that body
holds nothing the request needs), so a request's C or L edge inside its junction points at a granted body, which owns
its path and exit room and drives out without asking again; its order edges point at earlier requests (time order, no
cycle). A loop would then need a body standing inside a junction holding space another junction needs, which the
reservation's run (P2-1112 last_path, and P2-1127 for split paths) already forbids.

## The one class fix (reservation, with the pair compare it reads)

**The safe line.** traffic_junction.gd: the line a body stops at for a junction path is not the path's start but the
first route metre (on the pieces before the path) whose span would meet the junction's footprint by the ledger's own
pair compare; `reach()` never claims past it without the reservation, `serve()` reserves from it through the path and
the exit room, all or nothing (the run rule of last_path holds as now). `_give_up` then has nothing to undo, so the wait
graph keeps its rule unchanged.

For the line to stay local on a two-way road, the pair compare it reads must not hold a whole 108 m lane: in
traffic_space.gd blocker() and violations(), an **opposite-way side pair compares the two owners' real half widths**
(both are on record: Space.bodies hw) against the line gap where their spans are abreast (mapped onto the pair's axis,
as the shallow follow does), instead of whole-stretch on the table's 13 m bus corridor. At CP the line gap is 3.20 m:
a car beside a car needs 2 x 0.9 + PASS_M 0.3 = 2.1 m plus both bend overhangs (at most 0.57 m), so every pair seen
passes beside each other; two buses abreast (2.9 m + overhang) still conflict where abreast, and the safe line keeps
that from looping. Without this part the safe line of s2469.3 is its far end (the exit of jn249782331), the
reservation chains over the whole road and CP's two-way roads run single file: loop free but slow.

No new rule outside the ledger and the reservation; traffic_guard.gd, traffic_way.gd, traffic_sweep.gd and the old
ring branches are not touched (knowledge RP-192 line).

## The property test (fails on any instance) and its output today

Proposed for test_traffic_junction.gd (or test_traffic_waits.gd): W checked every tick on made sites driven by the
kinematic driver (JTest._tick) and the wait graph, with random kinds and arrival offsets per seed: (1) the head-on site
below (shape A), (2) a merge whose waiting approach is a 1.7 m stub lane beside a long curving path with a held
follower on it (shape B), (3) the crossing sites of test_traffic_space.gd `_sites()`. Asserts: W holds every tick, no
loop stands LOOP_S, every body passes. Any waiting body that holds footprint space breaks W in the tick it does, so the
test fails on any instance of the class, not only on the loops that happen to close.

The check, as written in the scratch test (game/tests/test_p2_1126_scratch.gd, removed again):

```gdscript
static func w_breaks(J: RefCounted) -> Array:
	var sp: RefCounted = J.sp
	var lanes: RefCounted = sp.lanes
	var out := []
	var room := Conf.BODY_L + 2.0 * Space.E_M + Junction.GAP_M
	for o: Variant in J.reqs:
		var b: Dictionary = sp.bodies.get(o, {})
		if b.is_empty():
			continue
		var cl := str(J.reqs[o].cluster)
		for r: Array in sp.route_spans(b, float(b.rear), float(b.front)):
			for c: Dictionary in Conf.of(lanes.piece(str(r[0]))):
				if float(c.s0) >= float(r[2]) or float(c.s1) <= float(r[1]):
					continue
				var q := str(c.q)
				var Q: Dictionary = lanes.piece(q)
				var hi := -1.0
				if Junction.is_path(Q) and J.cluster(q) == cl:
					hi = float(Q.length)
				else:
					for bk: String in Q.get("back", []):
						if Junction.is_path(lanes.piece(bk)) and J.cluster(bk) == cl:
							hi = room
				if hi > 0.0 and float(c.q0) < hi and float(c.q1) > 0.0:
					out.append("%s on %s [%.2f,%.2f] vs %s [%.2f,%.2f] %s" % [o, r[0], float(r[1]), float(r[2]), q, float(c.q0), float(c.q1), c.kind])
	return out
```

(After the fix the check reads the ledger's pair compare instead of the raw stretches, so an opposite pair whose bodies
fit beside each other is not a break.)

The made head-on site: road A west of the junction (AI east-bound in, AO west-bound out, lines 3.0 m apart, lanes 3.2 m
wide, a whole-stretch opposite side pair, as CP), road B north of it (BI, BO the same), P1 AI -> BO, P2 BI -> AO (they
cross). Body 1 on AI to BO, body 2 on BI to AO, kinds from car, auto, two-wheeler, bus.

**Before (today's code, 59328a551), `GODOT_TEST_ONLY=p2_1126_scratch npm run test:godot`, load 3.6 on 12 cores:**

```
seed 0: W broken 1495 ticks (first t 5.12 1 on AI [34.72,60.00] vs AO [0.00,60.00] side), loops 1, oldest 21.7 s, passed 0 of 2
seed 1: W broken 1465 ticks (first t 5.62 2 on BI [44.20,60.00] vs BO [0.00,60.00] side), loops 1, oldest 21.5 s, passed 0 of 2
...
seed 6: W broken 1551 ticks (first t 4.18 2 on BI [37.76,60.00] vs BO [0.00,60.00] side), loops 1, oldest 23.2 s, passed 0 of 2
...
seed 11: W broken 1445 ticks (first t 5.95 1 on AI [45.07,60.00] vs AO [0.00,60.00] side), loops 1, oldest 21.5 s, passed 0 of 2
FAIL test_p2_1126_scratch test_head_on_at_a_junction_of_two_way_roads
    invariant W: no waiting body holds space its junction's reservations need (12 of 12 seeds broke it)
    no loop of the wait graph stands 5 s (12 of 12 seeds)
    both bodies pass in 30 s (0 of 12 seeds)
```

**After:** not run. This task is read only (no game code change), so the fix and its after output belong to P2-1112
attempt 2, which carries the fix. Its pass bar: the test above green (W 0 of 12, no loop standing, 12 of 12 pass) and
the CP and frame quick soaks with KALESH_SOAK_SPACE=1 at 0 dead locks and no 20 s junction path stand.

The scenario that fails today and should pass after: the quick soak, `GODOT_TEST_ONLY=traffic_separation
KALESH_SOAK_SPACE=1 KALESH_SOAK_SITE=cp_inner npm run test:godot` (and `KALESH_SOAK_SITE=frame_ring`). Today:

```
cp_inner_circle (space): no dead lock by the wait graph (1 loops stood 5 s within sight of the pin)
cp_inner_circle (space): no body standing 20 s on a junction path (longest 22.4 s: seed 9 jn249782337.0:1 ...)
frame_ring_road_isbt (space): no dead lock by the wait graph (2 loops stood 5 s within sight of the pin)
frame_ring_road_isbt (space): no body standing 20 s on a junction path (longest 21.1 s: seed 9 f:jf4963.4:0 ... "class": "loop")
```

The CP 22.4 s stand also needs P2-1127 (split path reservation).

## Findings as tasks

- The class fix (safe line plus the opposite pair width compare): carried by P2-1112 attempt 2, no new task.
- P2-1127 (bug, priority 1): reservation through a split junction path (path piece straight into path piece).
- P2-1128 (tooling, polish, priority 3): loop rows of audit.space name their shape (pieces, edges, conflict pair), the
  soak prints the W break count, the soak header's stale ITO line.

## Not judged here

Cost: CP tick 2.44 to 2.52 ms, frame 6.07 to 6.29 ms, wait graph step 0.14 and 0.29 ms, at load 3.6 to 5.5 on 12
cores (a gameplay builder ran beside). Printed only; the window judges cost.
