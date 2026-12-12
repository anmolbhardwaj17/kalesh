## (P2-1191) The space ledger (traffic_space.gd, traffic_follow.gd) against the bodies as the ledger ring draws them
## (traffic_space_ring.gd place: the middle on its piece's line by traffic_geo.gd frame, the narrow lane's keep left,
## clamped to Space.bound). Two causes let two bodies the ledger had both granted into each other on the frame Ring Road
## by the ISBT (P2-1132 attempt 1, full soak: 83 checks over 0.05 m, worst 0.26 m):
## - the follow along a shallow pair read another owner's span ending up to a pad (BEHIND_M, kept for two bodies abreast
##   at a stop line) past a claim's start as behind it, and a claim grows a few centimetres a tick, each step asked from
##   the last one's end: two moving cars abreast at the wide end of a lane drop (f:s1841.5:2 closing in on f:s1841.4:1
##   from 2.6 m to 1.75 m apart) leapfrogged each other a pad a step and drove on side by side into a gap too narrow for
##   both (seed 11, t 121.15 to 128.9, 0.06 to 0.26 m). Now the pad is read from the body's front (Follow.hit front_s).
## - the width compare of a pair whose lines stay apart (or run opposite ways) measured the lines' gap, but a body's
##   box runs straight on past its piece's end by up to its half length: a car at the end of junction path
##   f:jf4962.0:0 (a 42 degree kink into f:s1578.4:0) reached 0.45 m from f:s1578.3:0's line, where the lines' gap is
##   2.6 m (seed 13, t 251.2, an auto on the stub, 0.06 m). Now the gap is the drawn one (Follow.gap_of).
## Each printed row is rebuilt from its real lines (fixtures read from the city tiles) and must fail on main's ledger;
## the class test runs both causes over every frame tile (the composite city tiles, gitignored: skipped without them)
## and prints its instance counts.
extends RefCounted

const Space := preload("res://ai/traffic_space.gd")
const Conf := preload("res://ai/traffic_conflicts.gd")
const Follow := preload("res://ai/traffic_follow.gd")
const TG := preload("res://ai/traffic_geo.gd")
const SpaceTest := preload("res://tests/test_traffic_space.gd")
const Lanes := preload("res://world/systems/lanes.gd")
const TileIndex := preload("res://world/streaming/tile_index.gd")
const TileReader := preload("res://world/streaming/tile_reader.gd")
const CityIndex := preload("res://world/streaming/city_index.gd")
const Check := preload("res://tests/check.gd")

var t
var tree: SceneTree

const DT := 1.0 / 60.0
## Two drawn boxes deeper inside each other than this overlap (test_traffic_separation.gd OVER_M), metres.
const OVER_M := 0.05
const LANE_DROP_FIX := "res://tests/fixtures/frame_s1841_lane_drop.json"
const CLUSTER_FIX := "res://tests/fixtures/frame_jf4962_cluster.json"
## The bodies of the printed rows as the soak drew them: [half length, half width].
const CAR_ANY := [1.72, 0.88]
const CAR_247 := [2.0, 0.97]
const AUTO_273 := [1.32, 0.68]
## The ring's bumper gap (traffic_space_ring.gd GAP_M) and the claim a moving body keeps past it in the drives, metres.
const GAP_M := 1.6
const CLAIM_M := 8.0
## A joint whose pieces turn more than this (radians) or jog more than JOG_M is one a box runs on past.
const KINK := 0.035
const JOG_M := 0.05


## A made lane system of a fixture's pieces (points relative to `o`), its conflict table built.
static func fixture(path: String, o: Vector3) -> RefCounted:
	var doc: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(path))
	var back := {}
	for p: Dictionary in doc.pieces:
		for n: String in p.next:
			back[n] = (back.get(n, []) as Array) + [p.id]
	var list := []
	for p: Dictionary in doc.pieces:
		var pts := []
		for q: Array in p.pts:
			pts.append(o + Vector3(float(q[0]), float(q[1]), float(q[2])))
		list.append([p.id, p.kind, pts, p.next, back.get(p.id, []), float(p.width)])
	var lanes: RefCounted = SpaceTest.new()._made(list)
	var ids := PackedStringArray()
	for p: Dictionary in doc.pieces:
		ids.append(str(p.id))
	Conf.build(lanes, ids)
	return lanes


## Route metres of piece `pid`'s start on `route`.
static func off_of(lanes: RefCounted, route: Array, pid: String) -> float:
	var s := 0.0
	for id: String in route:
		if id == pid:
			return s
		s += float(lanes.piece(id).length)
	return -1.0


## Body `o` of the ledger drawn as traffic_space_ring.gd place stands it (a short body: its middle on its piece's line
## by traffic_geo.gd frame, the narrow lane's keep left, clamped to its bound by Space.slide, which keeps the offset on
## its record): {p, f, l, hl, hw, vis} for traffic_geo.gd box_overlap.
static func pose(lanes: RefCounted, sp: RefCounted, o: Variant) -> Dictionary:
	var b: Dictionary = sp.bodies[o]
	var P: Dictionary = sp.piece_at(b)
	var k := (b.route as PackedStringArray).find(str(P.id))
	var s := float(b.u) - (b.off as PackedFloat32Array)[k]
	var hw := float(b.hw)
	var fr: Array = TG.frame(P, s, hw, TG.keeps_left(lanes, P))
	var dir: Vector3 = fr[1]
	var flat := Vector3(dir.x, 0.0, dir.z).normalized()
	var left := Vector3(flat.z, 0.0, -flat.x)
	var line: Vector3 = TG.frame(P, s, hw, false)[0]
	var got := float(sp.slide(o, ((fr[0] as Vector3) - line).dot(left), true))
	return {"p": line + left * got, "f": flat, "l": left, "hl": float(b.hl), "hw": hw, "vis": true, "piece": str(P.id), "s": s}


## Two bodies put down on the ledger and drawn: A first, then B. {admitted (both granted and no invariant broken with
## their offsets), depth (their drawn boxes' overlap), why}.
static func put_two(lanes: RefCounted, ra: Array, ua: float, ka: Array, rb: Array, ub: float, kb: Array) -> Dictionary:
	var sp: RefCounted = Space.new(lanes)
	var ea: Dictionary = sp.enter(1, PackedStringArray(ra), ua, float(ka[0]), float(ka[1]))
	if not bool(ea.ok):
		return {"admitted": false, "depth": 0.0, "why": "A refused"}
	var A := pose(lanes, sp, 1)
	var eb: Dictionary = sp.enter(2, PackedStringArray(rb), ub, float(kb[0]), float(kb[1]))
	if not bool(eb.ok):
		return {"admitted": false, "depth": 0.0, "why": "B refused by %s (%s on %s)" % [eb.get("by"), eb.get("why", ""), eb.get("piece", "")]}
	var B := pose(lanes, sp, 2)
	var v: Array = sp.violations()
	return {"admitted": v.is_empty(), "depth": TG.box_overlap(A, B, 0.0), "why": str(v), "A": A, "B": B}


## Two bodies driven on the ledger as the ledger ring drives them (each tick, in id order: its claim on toward a want
## CLAIM_M past its bumper gap, granted as far as the ledger lets it; a move inside it at up to `v`; its rear given
## back; drawn): {ticks, worst (deepest drawn overlap), worstAt, breaks (ticks with an invariant break naming both),
## moved: [A metres, B metres]}. `fronts` the claim each reaches first ([A, B] route metres, -1: none).
static func drive_two(lanes: RefCounted, ra: Array, ua: float, ka: Array, rb: Array, ub: float, kb: Array, secs: float, v: float, fronts := [-1.0, -1.0]) -> Dictionary:
	var sp: RefCounted = Space.new(lanes)
	var out := {"ticks": 0, "worst": 0.0, "worstAt": "", "breaks": 0, "moved": [0.0, 0.0], "put": false, "firstBreak": ""}
	var routes := [ra, rb]
	var us := [ua, ub]
	var ks := [ka, kb]
	for i in 2:
		if not bool(sp.enter(i + 1, PackedStringArray(routes[i]), float(us[i]), float(ks[i][0]), float(ks[i][1])).ok):
			return out
		pose(lanes, sp, i + 1)
		if float(fronts[i]) > 0.0:
			sp.reach(i + 1, float(fronts[i]))
	out.put = true
	for n in int(secs / DT):
		out.ticks = n + 1
		var boxes := []
		for i in 2:
			var o := i + 1
			var b: Dictionary = sp.bodies[o]
			var fr := float(b.u) + float(b.hl) + Space.E_M
			sp.reach_most(o, fr + GAP_M + CLAIM_M)
			var room := float(b.front) - fr - GAP_M
			var step := clampf(room, 0.0, v * DT)
			if step > 1e-6 and sp.move(o, step):
				out.moved[i] = float(out.moved[i]) + step
			sp.release(o)
			boxes.append(pose(lanes, sp, o))
		var d := TG.box_overlap(boxes[0], boxes[1], 0.0)
		if d > float(out.worst):
			out.worst = d
			out.worstAt = "t %.2f: A on %s s %.2f, B on %s s %.2f" % [n * DT, boxes[0].piece, float(boxes[0].s), boxes[1].piece, float(boxes[1].s)]
		var br := false
		for x: String in sp.violations():
			if x.begins_with("C ") and (x.ends_with(" 1 2") or x.ends_with(" 2 1")):
				br = true
		if br:
			out.breaks = int(out.breaks) + 1
			if str(out.firstBreak) == "":
				out.firstBreak = "t %.2f: A on %s s %.2f, B on %s s %.2f" % [n * DT, boxes[0].piece, float(boxes[0].s), boxes[1].piece, float(boxes[1].s)]
	return out


## Row 1 (seed 11, t 121.1): car 109 on lane 5 (f:s1841.5:1, front at route metre 40.17 from f:s1841.5:0's start) and
## car 182 abreast on lane 4 (f:s1841.4:1, front 39.91 from f:s1841.4:0's start), both at about 3.2 m/s, as the soak
## had them a tick before the break: driven on, they never stand in each other and the one behind follows.
func test_row_two_cars_abreast_into_the_lane_drop() -> void:
	var lanes := fixture(LANE_DROP_FIX, SpaceTest.O + Vector3(4000, 0, 0))
	var ra := ["f:s1841.5:0", "f:s1841.5:1", "f:s1841.5:2", "f:s1842.4:0"]
	var rb := ["f:s1841.4:0", "f:s1841.4:1", "f:s1842.4:0"]
	var r := drive_two(lanes, ra, 32.48, CAR_ANY, rb, 32.69, CAR_ANY, 8.0, 3.2, [40.17, 39.91])
	print("    lane drop f:s1841.5:2 / f:s1841.4:1, two cars abreast at 3.2 m/s for 8 s: put %s, worst drawn overlap %.3f m (%s), ticks with a C break %d (first %s), moved %.1f and %.1f m" % [
		r.put, float(r.worst), r.worstAt, int(r.breaks), r.firstBreak, float(r.moved[0]), float(r.moved[1])])
	t.ok(bool(r.put), "both cars put down abreast as the soak had them")
	t.ok(float(r.worst) <= OVER_M, "the two cars never stand over %.2f m inside each other (worst %.3f m: %s)" % [OVER_M, float(r.worst), r.worstAt])
	t.ok(int(r.breaks) == 0, "invariant C never breaks between them (%d ticks, first %s)" % [int(r.breaks), r.firstBreak])
	t.ok(minf(float(r.moved[0]), float(r.moved[1])) > 8.0, "both drive on, one behind the other (%.1f and %.1f m)" % [float(r.moved[0]), float(r.moved[1])])


## Row 2 (seed 13, t 251.2): car 247 with its middle at f:jf4962.0:0 s 13.71 (0.12 m before the path's end, a 42
## degree kink into f:s1578.4:0) and auto 273 on the stub f:s1578.3:0 at s 1.86: the ledger never grants both while
## their drawn boxes stand in each other; nor any pose of the car in the path's last 2 m and the auto along the stub.
func test_row_car_past_the_path_end_beside_the_stub() -> void:
	var lanes := fixture(CLUSTER_FIX, SpaceTest.O + Vector3(9500, 0, 400))
	var ra := ["f:s2067.2:3", "f:jf4962.0:0", "f:s1578.4:0", "f:s1579.4:0", "f:jf4963.0:0", "f:s1887.4:0"]
	var rb := ["f:jf4962.1:0", "f:s1578.3:0", "f:s1579.3:0", "f:jf4963.1:0", "f:s1887.3:0"]
	var oa := off_of(lanes, ra, "f:jf4962.0:0")
	var ob := off_of(lanes, rb, "f:s1578.3:0")
	var row := put_two(lanes, ra, oa + 13.71, CAR_247, rb, ob + 1.86, AUTO_273)
	print("    the printed pose: admitted %s, drawn overlap %.3f m (%s)" % [row.admitted, float(row.depth), row.why])
	t.ok(not (bool(row.admitted) and float(row.depth) > OVER_M), "the printed pose is never granted with the boxes %.3f m inside each other (%s)" % [float(row.depth), row.why])
	var bad := 0
	var poses := 0
	var worst := 0.0
	var at := ""
	var la := float(lanes.piece("f:jf4962.0:0").length)
	var lb := float(lanes.piece("f:s1578.3:0").length)
	var sa := la - 2.0
	while sa <= la - 0.01 + 1e-6:
		var sb := 0.0
		while sb <= lb + 1e-6:
			var r := put_two(lanes, ra, oa + sa, CAR_247, rb, ob + sb, AUTO_273)
			poses += 1
			if bool(r.admitted) and float(r.depth) > OVER_M:
				bad += 1
				if float(r.depth) > worst:
					worst = float(r.depth)
					at = "car s %.2f, auto s %.2f" % [sa, sb]
			sb += 0.25
		sa += 0.25
	print("    car in the last 2 m of f:jf4962.0:0 against the auto along f:s1578.3:0: %d poses, %d granted inside each other (worst %.3f m at %s)" % [poses, bad, worst, at])
	t.ok(poses > 100 and bad == 0, "no pose granted with the boxes over %.2f m inside each other (%d of %d, worst %.3f m at %s)" % [OVER_M, bad, poses, worst, at])


## (pure) The drawn gap (Follow.gap_of): the lines' gap where no stretch reaches a piece end; a line run on straight
## past its end by the body's half length and the pad; never more than the lines' gap.
func test_the_drawn_gap() -> void:
	var o := SpaceTest.O + Vector3(5000, 0, 0)
	# X runs north and ends at o; Q runs north 2 m west, from 3 m past X's end on; P runs north 3.5 m west all along
	var lanes: RefCounted = SpaceTest.new()._made([
		["X", "lane", SpaceTest._line(o, Vector3(0, 0, 20), Vector3.ZERO), [], []],
		["Q", "lane", SpaceTest._line(o, Vector3(-2, 0, -3), Vector3(-2, 0, -20)), [], []],
		["P", "lane", SpaceTest._line(o, Vector3(-3.5, 0, 20), Vector3(-3.5, 0, -20)), [], []],
	])
	var X: Dictionary = lanes.piece("X")
	var Q: Dictionary = lanes.piece("Q")
	var P: Dictionary = lanes.piece("P")
	var mid := {"gap": 3.5, "s0": 5.0, "s1": 10.0, "q0": 15.0, "q1": 20.0}
	t.ok(is_equal_approx(Follow.gap_of(mid, X, 2.0, P, 1.3), 3.5), "a stretch inside both pieces keeps the lines' gap")
	var along := {"gap": 3.5, "s0": 10.0, "s1": float(X.length), "q0": 0.0, "q1": float(P.length)}
	t.ok(is_equal_approx(Follow.gap_of(along, X, 2.0, P, 1.3), 3.5), "a run on along a parallel line keeps it")
	var ahead := {"gap": Vector2(2, 3).length(), "s0": 19.0, "s1": float(X.length), "q0": 0.0, "q1": 2.0}
	var g := Follow.gap_of(ahead, X, 2.0, Q, 1.3)
	t.ok(absf(g - 2.0) < 0.05, "a car (half length 2.0) at X's end reaches 2.3 m on and an auto (1.3) at Q's start 1.6 m back: 2.0 m apart (%.2f m; the lines 3.61 m)" % g)
	t.ok(Follow.gap_of({"gap": 1.0, "s0": 19.0, "s1": float(X.length), "q0": 0.0, "q1": 2.0}, X, 2.0, Q, 1.3) <= 1.0, "never more than the lines' gap")
	t.ok(is_equal_approx(Follow.gap_of({"gap": 3.5}, X, 2.0, Q, 1.3), 3.5), "a pair with no stretches kept reads its gap")
	t.ok(Follow.run_line(X, 0.0, float(X.length), 2.3).size() == 5, "a whole straight piece runs on at both ends")
