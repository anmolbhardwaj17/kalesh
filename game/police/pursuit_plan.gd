## The pursuit planner (P2-1161, was P3-018; GAMEPLAY_TRACK.md section 7). Pure logic on the lane graph of the loaded
## tiles (game/world/systems/lanes.gd, routes through game/ai/lane_router.gd): no scene, node or physics access. The
## same code serves the cop's barricade call (B) in M03 (P2-1174) and the patrol car pursuit (P3-032). The police
## force is invented (GAME.md respect rule); nothing here names a real unit.
##
## barricade(target): from the target's lane piece, heading and speed, the next real junction ahead on its lane chain
## (the straightest way on at each split) where a barricade fits: a junction of the lane model (paths sharing one
## junction id) where at least MIN_ROADS roads meet, MIN_AHEAD_M to MAX_AHEAD_M ahead along the chain (the near end
## raised to speed x LEAD_S so the cars have time to stand), its paths and the blocked arm at grade (layer 0: never on
## a flyover deck or in a tunnel), the arm wide enough for two cars across (MIN_ARM_M, at least two lanes). The arm is
## the road the target leaves the junction by; the cars stand STAND_M into it across its lanes in the target's
## direction, leaving the leftmost lane (the kerb lane: Delhi keeps left) open. A junction that fails is skipped with
## its reason (`skipped`) and the walk goes on.
## intercepts(bar, target_pos, spawns, n, mode): routes for up to n pursuit cars from the spawn points the caller marks
## as out of sight ({pos, piece, heading, hidden}), over OUT_OF_SIGHT_M from the target and on lanes connected to the
## arm, each the cheapest way to any piece of the arm (its lanes at the stand line or a far side lane that runs into the
## junction), nearest spawn first; a spawn with no way there within the DETOUR bound is passed over.
## box_in(car, clear): four slots (front, rear, left, right) round a stopped vehicle, each footprint clear by `clear`
## (Callable(Vector3) -> bool: the caller's building test; by default on the road surface) and of the others.
## Headings are compass radians (0 north, east PI/2); points world metres (east +X, north -Z).
extends RefCounted

const LaneRouter := preload("res://ai/lane_router.gd")
const Box := preload("res://police/pursuit_box.gd")

const MIN_AHEAD_M := 80.0
const MAX_AHEAD_M := 400.0
## The near end of the window is speed times this (seconds), at least MIN_AHEAD_M and at most MAX_LEAD_M.
const LEAD_S := 5.0
const MAX_LEAD_M := 300.0
## A spawn nearer the target than this (plan metres) is in sight.
const OUT_OF_SIGHT_M := 120.0
## Roads that meet at a real junction (a junction id joining two roads is a joint, not a junction).
const MIN_ROADS := 3
## The arm's width in the target's direction: two 1.9 m cars across with room (decisions.md 2026-12-12).
const MIN_ARM_M := 6.0
## How far into the arm the cars stand, metres past the junction path's end.
const STAND_M := 12.0
## The cars of a barricade, and a pursuit car's stand-in size (the patrol jeep of P2-1151 is about this).
const BARRICADE_CARS := 2
const CAR_LEN := Box.CAR_LEN
const CAR_W := Box.CAR_W
## Room left between a standing car and a lane edge or another car, metres.
const GAP_M := 0.15
## The most a barricade car stands slanted across the road, radians (60 degrees), and the step between rows.
const MAX_SLANT := 1.0472
const ROW_M := 7.0
## A pursuit car's mean speed on its route, for the arrival time (m/s).
const PURSUIT_MPS := 14.0
const MAX_STEPS := 400
## An intercept route costs at most DETOUR times the spawn's straight distance to the arm plus DETOUR_PAD (router cost
## units: metres times the small road factor plus turns); a dearer one is no intercept, and the bound keeps a search
## from a spawn with no way to the arm short. At most TRIES spawns are searched per car asked for.
const DETOUR := 3.0
const DETOUR_PAD := 400.0
const TRIES := 3
## How far from a spawn point given without its piece the lane it starts on may lie, metres.
const START_REACH_M := 15.0

var lanes: RefCounted
var router: RefCounted
## What the last intercepts() call searched: {searches, settled, misses} (the cost print of the caller and the tests).
var last := {"searches": 0, "settled": 0, "misses": 0}


func _init(lanes_system: RefCounted) -> void:
	lanes = lanes_system
	router = LaneRouter.new(lanes_system)


static func dir_of(h: float) -> Vector2:
	return Box.dir_of(h)


static func right_of(h: float) -> Vector2:
	return Box.right_of(h)


## The junction id of a junction path (`of` jn<node>.<k> -> jn<node>, with the tile's id prefix), else "".
static func junction_of(p: Dictionary) -> String:
	if str(p.get("kind", "")) != "path":
		return ""
	var of := str(p.get("of", ""))
	var id := str(p.id)
	var pre := id.substr(0, maxi(0, id.rfind(of))) if of != "" else ""
	return pre + (of.substr(0, of.rfind(".")) if of.rfind(".") > 0 else of)


## The road of a lane (`of` s<seg>.<lane> -> s<seg>, with the tile's id prefix): the lanes of both ways share it.
static func road_of(p: Dictionary) -> String:
	var of := str(p.get("of", ""))
	if of == "":
		return str(p.id)
	var id := str(p.id)
	return id.substr(0, maxi(0, id.rfind(of))) + of.get_slice(".", 0)


static func corners(pos: Vector3, h: float, len_m := CAR_LEN, wid_m := CAR_W) -> PackedVector2Array:
	return Box.corners(pos, h, len_m, wid_m)


static func overlaps(a: PackedVector2Array, b: PackedVector2Array, pad := 0.0) -> bool:
	return Box.overlaps(a, b, pad)


## The target's place on the graph: the given piece when it runs within 90 degrees of the heading, else the nearest
## piece the mode may use within 30 m running within 60 degrees of it. closest_on() fields, or {}.
func _place(target: Dictionary, mode: String) -> Dictionary:
	var pos: Vector3 = target.get("pos", Vector3.ZERO)
	var h := float(target.get("heading", NAN))
	var pid := str(target.get("piece", ""))
	if pid != "":
		var c: Dictionary = lanes.closest_on(pid, pos.x, pos.y, pos.z)
		if not c.is_empty() and (is_nan(h) or absf(wrapf(float(c.heading) - h, -PI, PI)) <= PI / 2.0):
			return c
	var best := {}
	for id: String in lanes.near(pos.x, pos.z, 30.0):
		if not LaneRouter.usable(lanes.piece(id), mode):
			continue
		var c: Dictionary = lanes.closest_on(id, pos.x, pos.y, pos.z, 4.0)
		if c.is_empty() or float(c.d) > 30.0 or (not is_nan(h) and absf(wrapf(float(c.heading) - h, -PI, PI)) > PI / 3.0):
			continue
		if best.is_empty() or float(c.d) < float(best.d):
			best = c
	return best


## The straightest way on from a piece for the mode (a path judged by its exit direction), or {}.
func _straightest(p: Dictionary, mode: String) -> Dictionary:
	var e := LaneRouter._end_dir(p.pts)
	var best := {}
	var best_dot := -2.0
	for n: Variant in p.next:
		var q: Dictionary = lanes.piece(str(n))
		if q.is_empty() or not LaneRouter.usable(q, mode):
			continue
		var s := LaneRouter._end_dir(q.pts) if str(q.kind) == "path" else LaneRouter._start_dir(q.pts)
		var dot := e.dot(s)
		if dot > best_dot or (dot == best_dot and str(q.id) < str(best.id)):
			best_dot = dot
			best = q
	return best


## The barricade for a target {piece (optional), pos, heading, speed, mode (the target's, default car)}; `pursuit`
## is the mode of the cars that stand. {ok, reason, target {piece, t}, minAheadM, aheadM, chain (piece ids from the
## target's piece to the junction's entry path), junction {id, centre, roads, paths}, arm {road, exit, heading, ref,
## lanes [{piece, lat, width, y}], widthM, openM, openEdge, leftEdge, rightEdge, inbound, pieces}, stands [{pos,
## heading, piece}], skipped [[junction id, why]]}.
func barricade(target: Dictionary, pursuit := "emergency") -> Dictionary:
	var mode := str(target.get("mode", "car"))
	var out := {"ok": false, "reason": "", "skipped": [], "target": {}, "minAheadM": 0.0, "aheadM": 0.0, "chain": PackedStringArray(),
		"junction": {}, "arm": {}, "stands": []}
	var at := _place(target, mode)
	if at.is_empty():
		out.reason = "no piece the %s may use under the target" % mode
		return out
	var speed := maxf(0.0, float(target.get("speed", 0.0)))
	var min_m := clampf(speed * LEAD_S, MIN_AHEAD_M, MAX_LEAD_M)
	out.target = {"piece": at.id, "t": float(at.t)}
	out.minAheadM = min_m
	var cur: Dictionary = lanes.piece(str(at.id))
	var dist := float(cur.length) - float(at.t)
	var chain := PackedStringArray([str(cur.id)])
	var seen := {junction_of(cur): true}
	for _s in MAX_STEPS:
		if dist > MAX_AHEAD_M:
			out.reason = "no junction for a barricade within %d m ahead" % int(MAX_AHEAD_M)
			return out
		var nx := _straightest(cur, mode)
		if nx.is_empty():
			out.reason = "the target's lane chain ends %d m ahead (the loaded graph)" % int(dist)
			return out
		chain.append(str(nx.id))
		var jid := junction_of(nx)
		if jid != "" and not seen.has(jid):
			seen[jid] = true
			if dist >= min_m:
				var b := _judge(jid, nx, pursuit)
				if b.ok:
					out.ok = true
					out.aheadM = dist
					out.chain = chain
					out.junction = b.junction
					out.arm = b.arm
					out.stands = b.stands
					return out
				(out.skipped as Array).append([jid, b.reason])
		dist += float(nx.length)
		cur = nx
	out.reason = "the chain walk stopped after %d pieces" % MAX_STEPS
	return out


## Whether junction `jid`, entered by path `entry`, takes a barricade: {ok, reason, junction, arm, stands}.
func _judge(jid: String, entry: Dictionary, pursuit: String) -> Dictionary:
	var out := {"ok": false, "reason": "", "junction": {}, "arm": {}, "stands": []}
	var p0: Vector3 = (entry.pts as PackedVector3Array)[0]
	var paths: Array[Dictionary] = []
	var centre := Vector3.ZERO
	for id: String in lanes.near(p0.x, p0.z, 60.0):
		var q: Dictionary = lanes.piece(id)
		if junction_of(q) != jid:
			continue
		if int(q.layer) != 0:
			out.reason = "a path of the junction is on a deck or in a tunnel (layer %d)" % int(q.layer)
			return out
		paths.append(q)
		centre += (q.pts as PackedVector3Array)[0]
	centre /= float(paths.size())
	# the exit: the straightest way through the junction's paths to the first lane
	var cur := entry
	for _k in 8:
		if str(cur.kind) == "lane":
			break
		var nx := _straightest(cur, pursuit)
		if nx.is_empty():
			break
		cur = nx
	if str(cur.kind) != "lane":
		out.reason = "no lane beyond the junction is loaded"
		return out
	if int(cur.layer) != 0:
		out.reason = "the arm is on a deck or in a tunnel (layer %d)" % int(cur.layer)
		return out
	var ref := _along(cur, STAND_M)
	var arm := _carriageway(cur, ref, pursuit)
	if (arm.lanes as Array).size() < 2 or float(arm.widthM) < MIN_ARM_M:
		out.reason = "the arm is too narrow (%d lanes, %.1f m)" % [(arm.lanes as Array).size(), float(arm.widthM)]
		return out
	var stands := _stands(arm, BARRICADE_CARS)
	if stands.is_empty():
		out.reason = "the cars do not fit across the arm"
		return out
	var ids := {}
	for q: Dictionary in paths:
		ids[q.id] = true
	# the roads that meet: lanes that run into a path of the junction and lanes a path runs into
	var roads := {}
	for q: Dictionary in paths:
		for n: Variant in q.next:
			var l: Dictionary = lanes.piece(str(n))
			if not l.is_empty() and str(l.kind) == "lane":
				roads[road_of(l)] = true
	for id: String in lanes.near(centre.x, centre.z, 50.0):
		var l: Dictionary = lanes.piece(id)
		if str(l.kind) != "lane":
			continue
		for n: Variant in l.next:
			if ids.has(str(n)):
				roads[road_of(l)] = true
				break
	if roads.size() < MIN_ROADS:
		out.reason = "a joint of %d roads, not a junction" % roads.size()
		return out
	arm["inbound"] = _inbound(ref, float(arm.widthM), ids)
	var pieces := PackedStringArray()
	for l: Dictionary in arm.lanes:
		pieces.append(str(l.piece))
	pieces.append_array(arm.inbound)
	arm["pieces"] = pieces
	arm["exit"] = str(cur.id)
	arm["road"] = road_of(cur)
	out.ok = true
	out.junction = {"id": jid, "centre": centre, "roads": roads.keys(), "paths": ids.keys()}
	out.arm = arm
	out.stands = stands
	return out


## The point `m` metres along a lane from its start, on into its own lane's next parts: {piece, pos, heading}.
func _along(p: Dictionary, m: float) -> Dictionary:
	var cur := p
	var left := m
	for _k in 6:
		var pts: PackedVector3Array = cur.pts
		for i in pts.size() - 1:
			var seg := Vector2(pts[i + 1].x - pts[i].x, pts[i + 1].z - pts[i].z)
			var l := seg.length()
			if l < 1e-4:
				continue
			if left <= l:
				return {"piece": str(cur.id), "pos": pts[i].lerp(pts[i + 1], left / l), "heading": atan2(seg.x, -seg.y)}
			left -= l
		var on := {}
		for n: Variant in cur.next:
			var q: Dictionary = lanes.piece(str(n))
			if not q.is_empty() and str(q.kind) == "lane" and str(q.of) == str(cur.of):
				on = q
				break
		if on.is_empty():
			break
		cur = on
	var e: PackedVector3Array = cur.pts
	var d := LaneRouter._end_dir(e)
	return {"piece": str(cur.id), "pos": e[e.size() - 1], "heading": atan2(d.x, -d.y)}


## The lanes of the arm's road in the target's direction across the stand line, left (kerb) first, side by side.
## {heading, ref, lanes [{piece, lat (metres right of ref), width, y}], widthM, openM, leftEdge, openEdge, rightEdge}.
func _carriageway(exit: Dictionary, ref: Dictionary, pursuit: String) -> Dictionary:
	var h := float(ref.heading)
	var rpos: Vector3 = ref.pos
	var rr := right_of(h)
	var road := road_of(exit)
	var by_lane := {}
	for id: String in lanes.near(rpos.x, rpos.z, 16.0):
		var q: Dictionary = lanes.piece(id)
		if str(q.kind) != "lane" or road_of(q) != road or int(q.layer) != int(exit.layer) or not LaneRouter.usable(q, pursuit):
			continue
		var c: Dictionary = lanes.closest_on(id, rpos.x, rpos.y, rpos.z, 2.5)
		if c.is_empty() or float(c.d) > 14.0 or absf(wrapf(float(c.heading) - h, -PI, PI)) > 0.45:
			continue
		var key := str(q.of)
		if by_lane.has(key) and float(by_lane[key].d) <= float(c.d):
			continue
		var cp: Vector3 = c.pos
		by_lane[key] = {"piece": id, "d": float(c.d), "lat": Vector2(cp.x - rpos.x, cp.z - rpos.z).dot(rr), "width": float(q.width), "y": cp.y}
	var all: Array = by_lane.values()
	all.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return float(a.lat) < float(b.lat))
	# keep the run of lanes side by side that holds the exit lane (a lane farther than its widths is another way)
	var k0 := 0
	for i in all.size():
		if str(all[i].piece) == str(ref.piece):
			k0 = i
			break
		if absf(float(all[i].lat)) < absf(float(all[k0].lat)):
			k0 = i
	var lo := k0
	var hi := k0
	while lo > 0 and _side_by_side(all[lo - 1], all[lo]):
		lo -= 1
	while hi < all.size() - 1 and _side_by_side(all[hi], all[hi + 1]):
		hi += 1
	var run: Array = all.slice(lo, hi + 1) if not all.is_empty() else []
	var out := {"heading": h, "ref": rpos, "lanes": run, "widthM": 0.0, "openM": 0.0, "leftEdge": 0.0, "openEdge": 0.0, "rightEdge": 0.0}
	if run.is_empty():
		return out
	var first: Dictionary = run[0]
	var last: Dictionary = run[run.size() - 1]
	out.leftEdge = float(first.lat) - float(first.width) * 0.5
	out.openEdge = float(first.lat) + float(first.width) * 0.5
	out.rightEdge = float(last.lat) + float(last.width) * 0.5
	out.widthM = float(out.rightEdge) - float(out.leftEdge)
	out.openM = float(first.width)
	return out


static func _side_by_side(a: Dictionary, b: Dictionary) -> bool:
	return float(b.lat) - float(a.lat) <= (float(a.width) + float(b.width)) * 0.5 + 1.0


## The largest slant (up to MAX_SLANT) at which a car spans at most `room` metres across the road, or -1.
static func _slant(room: float) -> float:
	if room < CAR_W:
		return -1.0
	var best := 0.0
	for deg in range(0, 61):
		var a := deg_to_rad(float(deg))
		if CAR_LEN * sin(a) + CAR_W * cos(a) <= room and a <= MAX_SLANT:
			best = a
	return best


## Where n cars stand across the arm's lanes right of the open kerb lane: side by side, each in its share of the
## blocked width, when a share holds a car; else one behind the other ROW_M apart, each across the whole of it.
func _stands(arm: Dictionary, n: int) -> Array:
	var h := float(arm.heading)
	var rpos: Vector3 = arm.ref
	var dd := dir_of(h)
	var rr := right_of(h)
	var open_e := float(arm.openEdge)
	var blocked := float(arm.rightEdge) - open_e
	if blocked < CAR_W + 2.0 * GAP_M:
		return []
	var cell := blocked / float(n)
	var abreast := cell >= CAR_W + 2.0 * GAP_M
	var room := (cell if abreast else blocked) - 2.0 * GAP_M
	var slant := _slant(room)
	var out: Array = []
	for i in n:
		var lat := open_e + (cell * (float(i) + 0.5) if abreast else blocked * 0.5)
		var ahead := (1.5 * float(i % 2)) if abreast else ROW_M * float(i)
		var at := Vector2(rpos.x, rpos.z) + rr * lat + dd * ahead
		var under: Dictionary = arm.lanes[0]
		for l: Dictionary in arm.lanes:
			if absf(float(l.lat) - lat) < absf(float(under.lat) - lat):
				under = l
		out.append({"pos": Vector3(at.x, float(under.y), at.y), "heading": wrapf(h + (slant if i % 2 == 0 else -slant), -PI, PI),
			"piece": str(under.piece), "lat": lat})
	return out


## Lanes of the far side: lanes running against the arm within its width plus 20 m of the stand line that lead into a
## path of the junction within three pieces (a dual carriageway's other road counts).
func _inbound(ref: Dictionary, width: float, jx_paths: Dictionary) -> PackedStringArray:
	var out := PackedStringArray()
	var rpos: Vector3 = ref.pos
	var h := float(ref.heading)
	for id: String in lanes.near(rpos.x, rpos.z, width + 20.0):
		var q: Dictionary = lanes.piece(id)
		if str(q.kind) != "lane" or int(q.layer) != 0:
			continue
		var c: Dictionary = lanes.closest_on(id, rpos.x, rpos.y, rpos.z, 2.5)
		if c.is_empty() or float(c.d) > width + 20.0 or absf(wrapf(float(c.heading) - h, -PI, PI)) < 2.6:
			continue
		var cur := q
		for _k in 3:
			var into := false
			for n: Variant in cur.next:
				if jx_paths.has(str(n)):
					into = true
			if into:
				out.append(id)
				break
			if (cur.next as Array).is_empty():
				break
			cur = lanes.piece(str(cur.next[0]))
			if cur.is_empty() or str(cur.kind) != "lane":
				break
	return out


## Routes to the arm for up to n pursuit cars of `mode` (lane_router.gd modes: emergency for a patrol car, car) from
## the spawns {pos, piece (optional), heading (NAN any), hidden (true: the caller has it out of sight)} over OUT_OF_SIGHT_M from the
## target, nearest spawn first; each route is the cheapest to any piece of the arm (its lanes at the stand line or a
## far side lane into the junction). [{spawn (index), ids, lengthM, etaS, end}].
func intercepts(bar: Dictionary, target_pos: Vector3, spawns: Array, n: int, mode := "emergency") -> Array:
	var out: Array = []
	if not bar.get("ok", false):
		return out
	var ends := {}
	for id: String in bar.arm.pieces:
		ends[id] = true
	var aim: Vector3 = (bar.stands[0] as Dictionary).pos
	var cands: Array = []
	for i in spawns.size():
		var s: Dictionary = spawns[i]
		var sp: Vector3 = s.get("pos", Vector3.ZERO)
		if not bool(s.get("hidden", true)) or Vector2(sp.x - target_pos.x, sp.z - target_pos.z).length() <= OUT_OF_SIGHT_M:
			continue
		cands.append([Vector2(sp.x - aim.x, sp.z - aim.z).length(), i])
	cands.sort_custom(func(a: Array, b: Array) -> bool: return float(a[0]) < float(b[0]) or (float(a[0]) == float(b[0]) and int(a[1]) < int(b[1])))
	var tries := 0
	last = {"searches": 0, "settled": 0, "misses": 0}
	for c: Array in cands:
		if out.size() >= n or tries >= n * TRIES:
			break
		var start := _start(spawns[int(c[1])], mode)
		if start.is_empty():
			continue
		tries += 1
		var ids := _search_any(str(start.id), ends, mode, float(c[0]) * DETOUR + DETOUR_PAD)
		last.searches += 1
		if ids.is_empty():
			last.misses += 1
			continue
		var m := -float(start.t)
		for id: String in ids:
			m += float(lanes.piece(id).length)
		out.append({"spawn": int(c[1]), "ids": ids, "lengthM": m, "etaS": m / PURSUIT_MPS, "end": ids[ids.size() - 1]})
	return out


## lane_router.gd search() with many goals: the cheapest route (the router's costs, heap and access rule) from piece
## `a` to the first goal it settles, or [] when none is reached within `limit` cost or the router's MAX_SETTLED pieces.
func _search_any(a: String, goals: Dictionary, mode: String, limit := INF) -> PackedStringArray:
	if goals.has(a):
		return PackedStringArray([a])
	var dist := {a: 0.0}
	var prev := {}
	var done := {}
	var heap: Array = [[0.0, a]]
	var hit := ""
	while not heap.is_empty() and done.size() <= LaneRouter.MAX_SETTLED:
		var top: Array = LaneRouter._pop(heap)
		var id: String = top[1]
		if done.has(id):
			continue
		if float(top[0]) > limit:
			break
		done[id] = true
		if goals.has(id):
			hit = id
			break
		var p: Dictionary = lanes.piece(id)
		for nv: Variant in p.next:
			var nid := str(nv)
			if done.has(nid):
				continue
			var q: Dictionary = lanes.piece(nid)
			if q.is_empty() or not LaneRouter.usable(q, mode):
				continue
			var nd: float = float(top[0]) + router._cost(p, q, mode)
			if nd < float(dist.get(nid, INF)):
				dist[nid] = nd
				prev[nid] = id
				LaneRouter._push(heap, [nd, nid])
	last.settled += done.size()
	if hit == "":
		return PackedStringArray()
	var ids := PackedStringArray([hit])
	while ids[0] != a:
		ids.insert(0, str(prev[ids[0]]))
	return ids


## The lane a spawn starts on: its `piece` when given (a traffic spawn knows its lane), else the nearest lane piece the
## mode may use within START_REACH_M, along its heading when given.
func _start(s: Dictionary, mode: String) -> Dictionary:
	var sp: Vector3 = s.get("pos", Vector3.ZERO)
	var h := float(s.get("heading", NAN))
	var pid := str(s.get("piece", ""))
	if pid != "":
		var q: Dictionary = lanes.piece(pid)
		return lanes.closest_on(pid, sp.x, sp.y, sp.z) if str(q.get("kind", "")) == "lane" and LaneRouter.usable(q, mode) else {}
	var best := {}
	for id: String in lanes.near(sp.x, sp.z, START_REACH_M):
		var q: Dictionary = lanes.piece(id)
		if str(q.kind) != "lane" or not LaneRouter.usable(q, mode):
			continue
		var c: Dictionary = lanes.closest_on(id, sp.x, sp.y, sp.z, 4.0)
		if c.is_empty() or float(c.d) > START_REACH_M or (not is_nan(h) and absf(wrapf(float(c.heading) - h, -PI, PI)) > PI / 3.0):
			continue
		if best.is_empty() or float(c.d) < float(best.d):
			best = c
	return best


## The whole plan for a barricade call: barricade() then intercepts() for n cars. Adds routes, targetEtaS and us
## (the cost of this call, microseconds).
func plan(target: Dictionary, spawns: Array, n: int, mode := "emergency") -> Dictionary:
	var t0 := Time.get_ticks_usec()
	var bar := barricade(target, mode)
	bar["routes"] = intercepts(bar, target.get("pos", Vector3.ZERO), spawns, n, mode) if bar.ok else []
	bar["targetEtaS"] = float(bar.get("aheadM", 0.0)) / maxf(1.0, float(target.get("speed", 0.0)))
	bar["us"] = Time.get_ticks_usec() - t0
	return bar


## Four box-in slots round a stopped vehicle (game/police/pursuit_box.gd box_in).
func box_in(car: Dictionary, clear := Callable()) -> Dictionary:
	return Box.box_in(lanes, car, clear)
