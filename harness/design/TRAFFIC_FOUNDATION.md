# Traffic foundation: one owner of road space

Written 2026-12-10 for replan RP-192. Owner, 2026-12-10: "but how are we trying to fix this overlpaiing this man, im confused why is this even happening is our system wrongly built for this to even happen", then "bro our foundation should be good other wise these makeshift chnages and fix will never scale".

Short answer to the owner: yes, the system is built in a way that lets overlaps happen. Nothing owns road space. Each vehicle asks about a dozen separate rules whether it may move, and each rule sees the road a little differently. This page says what is wrong at the root, the model that replaces it, what we keep, and the order of the work.

## 1. What the traffic is today (measured 2026-12-10, main)

- 17 files in `game/ai/traffic*.gd`, 5,160 lines. The lane data is `game/world/systems/lanes.gd` (259) and the router `game/ai/lane_router.gd` (274).
- Kinematic bodies step along lane and junction path polylines. A body is a Dictionary: piece id, `s` (its middle along the piece), `lat` (across the lane), `hl` and `hw` (half length and width), speed, and a drawn pose (`dp`, `hd`) that can differ from its lane pose (steered curve, a long body's chord).
- Three ways to run: the live ring round the player (`traffic_live.gd`, behind `--traffic-ring=on`), zones with signals on the golden streets (`traffic_zone.gd`, pd01 and pd02), and the old fixed count ring (`traffic_ring.gd`, used by benches and probes).
- One tick (`traffic.gd _tick`): build `bodies` (agents plus the player, the player's parked cars and any node in group "vehicles"), a 24 m grid every 4 ticks, then per agent `_think` every 6 ticks (far ones every 16) and `_go` or `_move` every tick (far ones one long step every 8 ticks), then `Live.step` (take out, put down), then the audit.

### Who decides "may I move here" in the live ring

| Rule | File | Reads | Size source | Pose read |
|---|---|---|---|---|
| Footprint scan with crossing and merge rules | traffic_geo.gd `free_ahead`, `_nose_room` | grid of bodies | a.hl, a.hw | drawn (dp, hd) for others, lane pose for self |
| Lane chain gap | traffic.gd `_gap_ahead` | by_piece | a.hl | `s` and `lat` only |
| Right of way at merges | traffic_way.gd `room` | agents within 140 m | a.hl | `s` along approach |
| Bus band (where a bus will sweep) | traffic_sweep.gd `room`, `own` | long bodies | chord | chord samples |
| Mutual stand breaker | traffic_guard.gd `unlock`, `_back` | a.ld chains | box | drawn |
| Lane change band | traffic_geo.gd `side_free`, habits `_move_over`, `behind_clear` | grid | a.hw | drawn middle |
| Steered curve stop | traffic_habits.gd `slide` | side_free | a.hw | drawn |
| Spawn spot | traffic_live.gd `put`, `_free` | bodies and agents | the kind's default half | lane pose |
| Signals (zones only) | traffic_signals.gd `room` | stop line | none | `s` |
| The guard (take a bad step back) | traffic_guard.gd `before`, `after`, `_squeeze`, `_edge` | grid | box | drawn |
| Stuck take out | traffic_live.gd `looked` (20 s), ring 14 s | a.wait | none | none |

Eleven rules, four views of where a body is, two sources of its size, and three clocks (every tick, every 6 ticks, every 8 or 16 ticks far away). About 1,600 lines exist only to keep bodies apart: the guard (372), the right of way order (353), the bus band (168), and the separation parts of geo, habits and live.

### Tests and soaks that exist

- `game/tests/test_traffic_separation.gd` (385 lines): the headless soak on the real lane graphs of three sites (CP arc, Ring Road south of ITO, frame Ring Road by the ISBT). 3 seeds x 60 s in the suite, 10 x 300 s with `KALESH_SOAK=full` (about 11 minutes a site on a loaded machine). Counts overlaps over 0.05 m and dead locks (held 20 s, or stood 19 s not behind the player).
- `test_traffic_way.gd` (233): a made site of three crossing paths. Its own header says these pass on the old code too; only the soak showed the fault.
- `test_traffic_live.gd` (325), `test_traffic.gd` (630), `test_traffic_empty_car.gd` (503), `test_traffic_solid.gd` (157), `test_traffic_riders.gd` (58).
- Scenarios `traffic_ring_cp`, `traffic_ring_frame`, `traffic_ring_ito` (real inputs, `--traffic-ring=on`).
- `npm run check:merge` maps `game/ai/` to `test_traffic.gd` and `test_people.gd`, plus every suite that names a changed file.

### What the gameplay lane depends on

- `lane_router.gd`: `search`, `route_to`, `usable`, `walkable`, `mode_of_tune`, `mode_of_player`. Called by the GPS (`game/ui/gps.gd`, `gps_reach.gd`), the minimap reads `lanes.near` and `lanes.piece` only, and the chaser (P2-1075) will call `route_to`. This contract does not change in any task below.
- Traffic reads the chaser as a body of group "vehicles". Today any such node that is not the player is read as a parked car (`still`), even when it moves. The new model reads it as a moving foreign body (section 3.6). The chaser needs no traffic task to start; traffic that does not yield to it stays a refine row (GAMEPLAY_TRACK.md).

## 2. What is wrong at the root

1. **Nobody owns space.** A body moves when each rule it asks says yes. No record says "this stretch of road is mine". Two rules that each let a body through can still put it inside another body.
2. **The rules see different worlds.** The spawn check used the kind's default size and the model set the real size after (a 12 m body born 0.25 m inside a car, P2-1093). Some rules read the lane pose, some the drawn pose, some a long body's chord. A body looks every 6 ticks and drives on cached room; a far body jumps 8 ticks at once.
3. **The guard is a take-back, not a lock.** It only stops a step that ends deeper. It cannot separate two bodies already inside each other, and every hold is a stop no rule owns: the wait resets, the blocker id is lost (`ld -1`), queues form behind it and read as dead locks. Four more rules (unlock, back off, squeeze, edge) and a 20 s take out break those stands, and each adds new ways to stand.
4. **Junctions are negotiated inside the box.** Bodies enter a junction path and then sort out who goes. Loops of three bodies on crossing paths (f:jf4853.8 and .12) and box blocking follow. The right of way order (P2-1094) fixed loops on paths and moved the stands onto lanes (28 frame dead locks from the slide stop).
5. **The lane graph is used raw.** 319 of 3,467 `next` links round CP point into a lane whose end, not start, meets the path. The traffic skips them; the signals and the GPS do not.

The chain P2-958, 1013, 1015, 1016, 1085, 1093, 1094 and the parked P2-1095 each closed one hole and the next run showed the next one. That is the sign of a missing owner, not of missing rules.

## 3. The target model

### 3.1 One size per body

A body's size is its drawn model's size (`meta.dims`), set once when the agent is made: the model is picked in `new_agent` (its own seeded draw, as today in `mesh_for`), not when the mesh is built. The kind's `half` is only the fallback for a stand-in with no model. The ledger, the scans that remain, the solid box (`traffic_solid.gd`) and the audit read this one value. The body pool is keyed by model, so a pooled body never brings another size.

### 3.2 Pieces, corridors and spans

- Every lane and junction path is a piece with arc length `s` from 0 to its length.
- A piece's **corridor** is its centre line widened to its half width plus the largest overhang a body can have on it: the steered curve's turn and a long body's chord cut on a bend (the sagitta of a 12 m body on that curve). This is computed once per piece.
- A body **owns** spans along its route: the span under its body, `[s - hl - e, s + hl + e]` (e = 0.3 m for its pose), on every piece that span reaches (the piece behind, the one it is on, the one ahead), plus a **claim** ahead of its front: its stopping distance at its speed plus the gap.
- **Invariant L:** on one piece, two bodies never own intersecting spans.
- **Pose bound:** a body's drawn box always lies inside its own spans' corridors. Kept by limiting `lat` to the lane's room and the curve's slope, and tested for every kind on straight pieces, bends and lane changes.
- From L and the pose bound: two bodies on the same piece cannot touch. Two bodies on pieces whose corridors never meet cannot touch. Section 3.3 covers pieces whose corridors do meet.

### 3.3 The conflict table

Computed once from geometry when tiles load (and for the cells a new tile touches): for every pair of pieces at the same level (under 3 m apart in height) whose corridors intersect, the stretch on each piece where they do. Kinds: crossing, merge (two paths into one lane), diverge, and side by side (two lanes whose centre lines run closer than their corridors allow: bad bake geometry at some junctions). A piece and its own `next` are not a conflict.

- **Invariant C:** for every conflict pair, two different bodies never own intersecting parts of the two stretches. Owning one side excludes the other.
- The finder starts from `traffic_way.gd parts()`, which already finds shared parts of paths; it widens to lanes and stores the stretches on the piece.
- Margin rule: the table is built with the largest body's overhang, so it is safe for every kind. A small body waits a little more often at a bad junction. That is the price of construction.

### 3.4 The ledger

A new module, `game/ai/traffic_space.gd`, holds per piece an ordered array of spans `(s0, s1, owner, kind)`, kind = body, claim or foreign. Operations:

- `claim(body, route_spans)`: all or nothing. Granted only when L and C hold for every span. A refusal returns the owner of the first span in the way: that is the blocker (section 3.8).
- `move(body, ds)`: shifts the body inside what it owns. A move past the end of its claim is refused; a move never needs a fresh scan.
- `release(body, upto_s)`: gives back what its rear has passed.
- `room(body)`: the distance from its front to the first span it does not own on its route, and who owns it.

The key is (piece, file). Today every lane has one file. A wide lane can later hold two files for narrow bodies (two-wheelers ride side by side; section 6), and a wider body owns both files. Building the key that way now costs nothing.

Clock: a body extends its claim when it thinks (every 6 ticks near, less far away) and moves every tick inside what it owns. Far bodies claim as far as their long step. The cached room and `lead_v` guess go away: what a body may drive into is what it owns.

### 3.5 Junction paths are reserved before entry

When a body's claim would cross a lane's end into a junction path, it asks for one reservation: the whole path, every conflict stretch on it, and room on the exit lane for its whole length plus the gap. All or nothing. It does not roll onto the path without it.

- Order: per junction (the cluster of paths linked by conflicts), first come first served by the time its front reached the stop zone, then by id. A later request is granted early only when it needs nothing an earlier waiting request needs (two movements that do not cross run together).
- Priority by road class (P2-1135, 2026-12-11): each approach of a cluster has a rank from its approach lane's road class only (class x 10, a link 5 under; no lane count tie break, so approaches of one class stay in plain time order). Waiting requests are served by rank, then by time; top rank requests that do not cross are granted together (the main road platoon); a lower rank request goes when its need is free and no waiting higher rank request needs it. A wait cap (ring.json, start 12 s) puts a lower rank request that has waited that long back into plain time order, so no approach starves. Why: pure first come first served passed the frame pair f:jf4962/63 one crossing movement at a time (5 to 8 s each) and stood a body 23.7 s in view. Signals (P2-961) gate approaches on top of this order. Measured later the same day: the 23.7 s frame stand is a stall, not capacity (a granted two-wheeler stood still 61 s at f:jf4962 while its speed read 8.43 m/s, and every oldest request of the cluster was refused behind it), so the rank rule merges on its made site and the frame bar moved to the stall fix (P2-1136, P2-1137).
- A granted body always advances (planned, P2-1137): a body whose u does not advance for 3 s while its speed reads over STAND_V is a fault the tests and the soak fail on, so no reader of the speed field (wait graph, stuck_s, junctionMaxS) can miss a stall. Ring density near a saturated junction is parked (DEFERRED.md, 2026-12-11).
- No loops inside a junction: a waiting body holds nothing in the junction, and the exit room rule means a body inside never waits for its exit (no box blocking).
- Release: each stretch goes back as the body's rear leaves it.
- Signals: a red approach is a closed gate on its reservations (`gate(approach, open)`). Ring signals (P2-961) use this; zone signals keep their own rule until the zones move (section 5).

### 3.6 Foreign bodies

The player on foot or in a vehicle, the vehicles nobody drives, people on the carriageway and the chaser are not ours to stop. Each step they are projected onto every piece whose corridor their box touches, as foreign spans with their side to side extent and their speed. Agents never claim into a foreign span, except to pass it inside the lane when the lane leaves room for the agent's width and margin beside the foreign extent (the old edge round a parked car, P2-790). A foreign body that drives into an agent's span (the player rams traffic) is a physics contact, counted apart, never an overlap of the invariant. The agent's claim is cut back behind it.

### 3.7 Lane change is a claim

A lane change claims the target lane at the same place: `[rear - back gap, front + front gap]`, mapped by `closest_on`. Granted, the body owns spans on both lanes until its steered curve ends, then releases the old lane. Refused, it does not start. A change once begun is never stopped half way by a band check (the slide stop of P2-1093 and the frame f:s1842.3 case cannot happen): its spans were granted before it began. Moving away from a body beside it needs nothing, because nothing about it changes.

### 3.8 Wait-for graph and the breaking rule

- Every body that wants to move and cannot names exactly one blocker: a body, a foreign body, a closed gate, or a junction queue head. A stop with no blocker is a fault and is counted with its id.
- Each live step the blockers form a graph with at most one edge out of each body. Following the chains is linear time. Each stopped body is in one class: in a moving queue, queued behind a foreign body, at a gate, or in a loop.
- **Breaking rule:** in a loop, the body that arrived last (by its arrival key) gives up its claim ahead and its junction request and picks another way on if one is free. A loop still standing after 5 s: its last arrival is taken out if out of sight; in sight it waits and the loop counts as a dead lock (a soak failure).
- By construction loops should be rare: junctions cannot loop (3.5), lanes are ordered (L), lane changes never wait half way (3.7). The graph is the measure that proves it, not one more stand breaker.
- The 20 s stuck take out stays only for bodies out of sight queued behind a foreign body (the player's car parked across a one lane road): the ring must stay alive.

### 3.9 Spawn and despawn through the ledger

A new body picks its piece, spot, kind and model with the same number of random draws per attempt, refused or not (P2-1095 found that refused spots changed the random stream, so seeds could not be compared). It claims its real size plus the spawn gap. Refused, the next attempt. Despawn releases everything at once.

### 3.10 The lane graph cleaned at load

`lanes.gd` checks every `next` and `back` link once when a tile attaches (and the cross-tile bridges): a link whose ends are over 2 m apart is retargeted to the lane whose start meets the path end within 2 m, else dropped, counted by source (pilot, frame, rim, bridge). Traffic, signals, the GPS and the chaser all read the clean graph. The bake and the lane bytes stay as they are (the map is locked); the bake's own fix is a refine row.

## 4. Kept, replaced, removed

**Kept as is:** `lane_router.gd` (contract unchanged), `traffic_bodies.gd` (meshes; only the size moves earlier), `traffic_solid.gd`, `traffic_signals.gd`, `traffic_indicators.gd`, `traffic_riders.gd`, `traffic_turns.gd`, `traffic_zone.gd`, `traffic_ring.gd` (the benches' fixed ring), `traffic_audit.gd` (the drawn box overlap count stays: the independent witness that the ledger is right), the ring config and density of `traffic_live.gd`, `traffic_geo.gd frame` and the steered curve maths (pose), horns.

**Replaced in the live ring:** the guard (`traffic_guard.gd`, all of it), the right of way order (`traffic_way.gd`; its shared part finder seeds the conflict table), the bus band (`traffic_sweep.gd`; long body spans and corridor overhang), `free_ahead` crossing and merge rules, `side_free`, `_gap_ahead`, `_nose_room` (the ledger's `room`), the slide band stop and `_move_over`'s band check (lane change claim), `edge_over`, squeeze and edge (foreign pass, 3.6), `Live._free` (spawn claim), unlock and back off (the wait-for graph), the wrong-way link skip (the clean graph; kept as a net until the cleanup).

**Removed at the end:** the replaced files and branches above, once the new ring has passed its soak and is the default (task F11). Two systems side by side for long is how this got here.

**Zones stay on the old step.** The golden streets (pd01, pd02) keep their zones, signals and step until the golden street sign off. Moving them is a DEFERRED.md row (section 7).

## 5. New module beside the old, behind a switch

Choice: a new module beside the current files, switched by `--traffic-space=on` (and `space` in `ring.json`), not a refactor in place.

Why this is the cheaper safe path:
- The live ring is already behind `--traffic-ring=on`; no player sees it by default, so a second switch inside it risks nothing in play.
- The ledger, conflicts, reservations and wait graph are pure logic. They are proven on small made graphs in seconds, with no soak. A refactor in place would have to keep eleven interlocking rules working at every step, and only a 10 x 300 s soak could tell (five rounds failed that way).
- The old ring stays as the fallback until the new one passes the three site soak. Then the default flips, and one task deletes the old rules.
- The zones and the golden street are not touched until they are moved on purpose.

Cost of the choice: for a few tasks two code paths exist in `traffic.gd` (`_go` picks one). The cleanup task (F11) is in the plan so this does not last.

## 6. Tests and the bar

- **Zero overlap stays the target.** The proof is the invariant, not a long soak per merge.
- `game/tests/test_traffic_space.gd` on made graphs, far from every tile: a straight lane, a merge of two paths at 7.5 degrees, three crossing paths (the made site of `test_traffic_way.gd`), two lanes 3.5 m and 2.2 m apart, a deck over a road, a 12 m bus over a piece end and round a bend, four junctions round a block with full exits (gridlock), a one lane road with a parked car, two bodies changing into each other's lane, the ITO bus beside a parked car, the frame f:s1842.3 nosed out car.
- A seeded property test: thousands of random claims, moves, lane changes, spawns and releases; after every operation invariants L and C hold and every drawn box is inside its corridors.
- Each merge runs these through `check:merge` (the suite names `res://ai/traffic_space.gd`). The quick soak form (3 seeds x 60 s a site) runs where the merge check picks it.
- The full soak (10 seeds x 300 s, three sites) runs once as the final check of the switch (F10), then in the window and at phase gates.
- Two wheelers riding side by side in one lane (kinds `lat` 1.1 m) need two files in a wide lane. Until F12 lands, the new ring keeps them in one file. It is a visible change of habit, so F12 is planned, not dropped.

## 7. Tasks in order (world lane, main checkout)

| Step | Task | One system |
|---|---|---|
| F1 | P2-1097 (kept, moved first) | The lane reader keeps only links that join |
| F2 | P2-1104 | One size source: the model picked when the agent is made (P2-1095's real size spawn) |
| F3 | P2-1105 | The conflict table from geometry |
| F4 | P2-1106 | The space ledger: spans, claims, foreign bodies |
| F5 | P2-1107 | Junction reservation before entry |
| F6 | P2-1108 | Lane change and in-lane passing as claims (P2-1096's cases) |
| F7 | P2-1109 | Wait-for graph and the breaking rule |
| F8 | P2-1110 | Spawn and despawn through the ledger |
| F9 | P2-1111 | The live ring on the ledger behind `--traffic-space=on` |
| F10 | P2-1112, cut into P2-1129 to P2-1137 (2026-12-10 and 2026-12-11) | P2-1129 the safe line; P2-1130 root cause of the queues; P2-1131 the run reservation over short lanes and the early run grant; P2-1135 junction priority by road class; P2-1136 root cause and P2-1137 fix of the granted body that never advances (the frame 20 s bar); P2-1133 no lane chain with no way on; P2-1134 the soak sees in-sight stands; P2-1132 the full soak and the switch on by default (closes refine row R-001) |
| F11 | P2-1113 | Delete the old ring rules |
| after | P2-1086 (kept) | Traffic and people rings on by default outside the golden corridor: the new to play item |
| F12 | P2-1114, priority 3 | Two files in a wide lane for two-wheelers |

Skipped into these: P2-1095 (to P2-1104 and P2-1110), P2-1096 (to P2-1108, P2-1109 and P2-1112). P2-961 (ring signals) waits for P2-1112 and uses the gate of P2-1107. The gameplay lane's chaser (P2-1075) waits for none of them.

Held: the zones (pd01, pd02) on the space model wait for the golden street sign off (DEFERRED.md row of 2026-12-10).
