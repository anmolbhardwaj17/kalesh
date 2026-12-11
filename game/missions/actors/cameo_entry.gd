## The cameo's way in (P2-1152, refine row R-202): the police jeep joins from a real side road ahead of the player, not
## from behind. find() walks the lane graph ahead of the player (the lane under them, then straight on, piece by piece)
## to the junctions between AHEAD_MIN_M and AHEAD_MAX_M along it, and at each one looks for side arms: lanes that come
## into the same junction (their junction paths share its node id, `jn<node>.<k>:<part>`) from the side (SIDE_MIN to
## SIDE_MAX off the player's way: an oblique arm that comes in from behind leaves the jeep behind the player and far
## from their lane), which the jeep's mode may use. The jeep is held HOLD_M up the arm from its stop line
## (chaser.gd takes the first candidate the player cannot see) and, when released, drives the arm to the stop line.
## The bake's lane pieces carry no back links, so the lane that feeds a junction path, and the lane before an arm, are
## found by their ends: the lane among the pieces near the path's start whose `next` names it.
## `lanes` answers piece(id), near(x, z, reach) and closest(x, y, z, reach, accept, max_dy) (game/world/systems/lanes.gd
## or a test double); `usable(piece) -> bool` is the jeep's mode. Points are world metres (east +X, north -Z), headings
## compass radians (0 north, east PI/2). Pure: no node.
extends RefCounted

const Model := preload("res://missions/actors/chaser_model.gd")

## The junctions looked at: this far along the player's way (m) from where they are.
const AHEAD_MIN_M := 60.0
const AHEAD_MAX_M := 260.0
## The hold: this far up the arm from its stop line (m); an arm (and the lanes before it) shorter than MIN_HOLD_M is
## no way in (the jeep would stand in the junction's sight).
const HOLD_M := 35.0
const MIN_HOLD_M := 14.0
## The stop line: this far back from the arm's end, the junction's mouth (m).
const STOP_M := 2.5
## A side arm comes in 65 to 135 degrees off the player's way (an arm in line is the road ahead or the way back; one
## under 65 degrees joins from behind, P2-1152's first M02 run: Barakhamba Road's 50 degree arm stood 20 m off the auto).
const SIDE_MIN := 1.134464
const SIDE_MAX := PI * 0.75
## The lane under the player: within this (m) and this turn of their heading.
const LANE_REACH_M := 12.0
const LANE_TURN := PI / 3.0
const MAX_STEPS := 40
## Candidates kept (the nearest junctions first).
const MAX_CANDIDATES := 6


## The candidate ways in ahead of a player at `at` heading `heading`: an array of {junction (node id), aheadM (along
## the player's way to the junction's mouth), arm (lane id), path (the arm's junction path id), side ("left" | "right",
## where the arm lies from the player's way), turnDeg (the arm's heading off the player's, positive from the left),
## mouth (the arm's end), stop (the stop line), hold (the hold point), holdHeading, holdM (hold to stop line), points
## (the drive from the hold to the stop line), ids (the lanes it runs on, the hold's first)}, nearest junction first,
## the near side (left) first at one junction. Empty when the player is on no lane or no junction ahead has a side arm.
static func find(lanes: Object, at: Vector3, heading: float, usable: Callable, ahead_min := AHEAD_MIN_M, ahead_max := AHEAD_MAX_M, hold_m := HOLD_M) -> Array:
	var out: Array = []
	var c := player_lane(lanes, at, heading)
	if c.is_empty():
		return out
	var cur: Dictionary = lanes.piece(str(c.id))
	var s := float(cur.get("length", Model.length_of(cur.pts))) - float(c.t)
	var seen := {}
	for step in MAX_STEPS:
		if s > ahead_max or out.size() >= MAX_CANDIDATES:
			break
		var nx := _loaded(lanes, cur.get("next", []))
		if nx.is_empty():
			break
		var first_path := ""
		for q: Dictionary in nx:
			if str(q.get("kind", "")) == "path":
				first_path = str(q.id)
				break
		if str(cur.get("kind", "lane")) == "lane" and first_path != "":
			var node := node_of(first_path)
			if s >= ahead_min and not seen.has(node):
				seen[node] = true
				for arm: Dictionary in arms(lanes, cur, node, usable):
					var h := hold_on(lanes, str(arm.arm), hold_m, usable)
					if h.is_empty():
						continue
					arm.merge(h)
					arm["junction"] = node
					arm["aheadM"] = snappedf(s, 0.1)
					out.append(arm)
		# straight on: the next piece with the least turn
		var best: Dictionary = {}
		var best_t := INF
		for q: Dictionary in nx:
			var tq := absf(Model.turn_of(cur, q))
			if tq < best_t:
				best_t = tq
				best = q
		cur = best
		s += float(cur.get("length", Model.length_of(cur.pts)))
	return out.slice(0, MAX_CANDIDATES)


## The lane under a player at `at` heading `heading`: lanes.closest() {id, pos, t, ...} on a lane piece within
## LANE_REACH_M that runs within LANE_TURN of the heading there, or {}.
static func player_lane(lanes: Object, at: Vector3, heading: float) -> Dictionary:
	var aligned := func(q: Dictionary) -> bool:
		if str(q.get("kind", "lane")) != "lane" or int(q.get("layer", 0)) != 0:
			return false
		var cq: Dictionary = lanes.closest_on(str(q.id), at.x, at.y, at.z)
		return not cq.is_empty() and absf(wrapf(float(cq.heading) - heading, -PI, PI)) <= LANE_TURN
	return lanes.closest(at.x, at.y, at.z, LANE_REACH_M, aligned, 4.0)


## The loaded pieces of a list of ids.
static func _loaded(lanes: Object, ids: Array) -> Array[Dictionary]:
	var out: Array[Dictionary] = []
	for id: Variant in ids:
		var q: Dictionary = lanes.piece(str(id))
		if not q.is_empty():
			out.append(q)
	return out


## The junction node of a junction path id (`jn<node>.<k>:<part>` -> `jn<node>`).
static func node_of(path_id: String) -> String:
	return path_id.get_slice(".", 0)


## The side arms of the junction `node` that lane `lin` (the player's) runs into: [{arm, path, side, turnDeg, mouth}],
## one per arm lane, the near side (left) and the squarest first.
static func arms(lanes: Object, lin: Dictionary, node: String, usable: Callable) -> Array:
	var lp: PackedVector3Array = lin.pts
	var m := lp[lp.size() - 1]
	var lin_h := Model.compass(lp[lp.size() - 2], lp[lp.size() - 1])
	var mine: Array = lin.get("next", [])
	var found := {}
	for pid: String in lanes.near(m.x, m.z, 40.0):
		if not pid.begins_with(node + ".") or mine.has(pid):
			continue
		var p: Dictionary = lanes.piece(pid)
		if p.is_empty() or str(p.get("kind", "")) != "path" or not usable.call(p):
			continue
		var pp: PackedVector3Array = p.pts
		if pp.size() < 2:
			continue
		var a := feeder(lanes, p)
		if a.is_empty() or str(a.id) == str(lin.id) or found.has(str(a.id)) or not usable.call(a):
			continue
		var ap: PackedVector3Array = a.pts
		var turn := wrapf(Model.compass(ap[ap.size() - 2], ap[ap.size() - 1]) - lin_h, -PI, PI)
		if absf(turn) < SIDE_MIN or absf(turn) > SIDE_MAX:
			continue
		# heading off the player's to the right (turn > 0) the arm comes in from their left
		found[str(a.id)] = {"arm": str(a.id), "path": pid, "side": "left" if turn > 0.0 else "right",
			"turnDeg": snappedf(rad_to_deg(turn), 0.1), "mouth": ap[ap.size() - 1],
			"score": absf(absf(turn) - PI / 2.0) + (0.0 if turn > 0.0 else 0.6)}
	var list: Array = found.values()
	list.sort_custom(func(x: Dictionary, y: Dictionary) -> bool: return float(x.score) < float(y.score))
	return list


## The lane piece (kind lane, at grade) whose `next` names piece `p`, found among the pieces near p's start; {}.
static func feeder(lanes: Object, p: Dictionary) -> Dictionary:
	var pp: PackedVector3Array = p.pts
	var s := pp[0]
	for id: String in lanes.near(s.x, s.z, 6.0):
		var q: Dictionary = lanes.piece(id)
		if q.is_empty() or str(q.get("kind", "lane")) != "lane" or int(q.get("layer", 0)) != 0:
			continue
		if not (q.get("next", []) as Array).has(str(p.id)):
			continue
		var qp: PackedVector3Array = q.pts
		if qp.size() >= 2 and Model.flat(qp[qp.size() - 1], s) < 3.0:
			return q
	return {}


## The hold on arm lane `arm_id`: hold_m up from the stop line (STOP_M short of the arm's end), on the arm and the
## lanes before it (straight on back, within SIDE_MIN of turn). {stop, hold, holdHeading, holdM, points (hold to stop
## line), ids}, or {} when the lanes give less than MIN_HOLD_M.
static func hold_on(lanes: Object, arm_id: String, hold_m: float, usable: Callable) -> Dictionary:
	var chain: Array = [lanes.piece(arm_id)]
	if (chain[0] as Dictionary).is_empty():
		return {}
	var total := Model.length_of((chain[0] as Dictionary).pts)
	var guard := 0
	while total < hold_m + STOP_M and guard < 8:
		guard += 1
		var head: Dictionary = chain[0]
		var prev := feeder(lanes, head)
		if prev.is_empty() or not usable.call(prev) or chain.any(func(x: Dictionary) -> bool: return str(x.id) == str(prev.id)):
			break
		if absf(Model.turn_of(prev, head)) > SIDE_MIN:
			break
		chain.push_front(prev)
		total += Model.length_of(prev.pts)
	var pts := PackedVector3Array()
	var ids := PackedStringArray()
	for q: Dictionary in chain:
		ids.append(str(q.id))
		for v: Vector3 in (q.pts as PackedVector3Array):
			if pts.is_empty() or pts[pts.size() - 1].distance_to(v) > 0.05:
				pts.append(v)
	var s_stop := Model.length_of(pts) - STOP_M
	var s_hold := maxf(0.0, s_stop - hold_m)
	if s_stop - s_hold < MIN_HOLD_M:
		return {}
	var run := PackedVector3Array()
	run.append(Model.point_at(pts, s_hold))
	var acc := 0.0
	for i in range(1, pts.size()):
		acc += Model.flat(pts[i - 1], pts[i])
		if acc > s_hold + 0.05 and acc < s_stop - 0.05:
			run.append(pts[i])
	run.append(Model.point_at(pts, s_stop))
	return {"stop": run[run.size() - 1], "hold": run[0], "holdHeading": Model.heading_at(pts, s_hold + 0.5),
		"holdM": snappedf(s_stop - s_hold, 0.1), "points": run, "ids": ids}
