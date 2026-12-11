## The flee mode's junction choice (P2-1143, M03 beats 2 and 3: the stolen car runs from Connaught Place toward ITO with
## the patrol car behind it). Pure: no node, no scene. chaser.gd asks it once per junction the car comes up to on its
## route (the lane router's route to the place it flees to): every way out of the junction is scored by how much it
## grows the car's distance from the player LOOK_M on (gain: the plan distance from the player then less the distance
## at the junction's mouth). The route's own way out is kept while it grows the gap; when it does not (the player is
## ahead on it, or cut across to it), the car takes the way out that grows the gap most, and the route is asked again
## from the end of that way out. Without a route (no place to flee to) it always takes the best way out.
## Points are world metres (east +X, north -Z).
extends RefCounted

const Model := preload("res://missions/actors/chaser_model.gd")

## How far down a way out its gain is read (m).
const LOOK_M := 50.0
## The route's way out is kept while its gain is above this (m): it grows the gap.
const KEEP_GAIN_M := 0.0
## The junction is decided when the car is this close to its mouth (m along the route).
const DECIDE_M := 45.0


## The gain of a way out: the plan distance from `player` to the point LOOK_M along `pts` (the junction path and the
## road after it, from the mouth) less the distance from `player` to the mouth (pts[0]).
static func gain(pts: PackedVector3Array, player: Vector3, look_m := LOOK_M) -> float:
	if pts.size() < 2:
		return -INF
	var at := Model.point_at(pts, look_m)
	return Model.flat(at, player) - Model.flat(pts[0], player)


## The way out to take. exits: [{id, pts}] (pts from the junction's mouth on), player: where the player is, route_id:
## the route's way out ("" for none). {id, gain, flee (true when it is not the route's), gains: {id: gain}}; id "" when
## there is no way out.
static func pick(exits: Array, player: Vector3, route_id := "") -> Dictionary:
	var out := {"id": "", "gain": -INF, "flee": false, "gains": {}}
	var best := ""
	var best_g := -INF
	for e: Dictionary in exits:
		var g := gain(e.pts, player)
		out.gains[str(e.id)] = snappedf(g, 0.01)
		if g > best_g:
			best_g = g
			best = str(e.id)
	if best == "":
		return out
	if route_id != "" and out.gains.has(route_id) and float(out.gains[route_id]) > KEEP_GAIN_M:
		out.id = route_id
		out.gain = float(out.gains[route_id])
		return out
	out.id = best
	out.gain = best_g
	out.flee = route_id != "" and best != route_id
	return out


## The ways out of the junction at the end of lane piece `lane_id`: [{id, pts, after}], each its junction path's points
## and the points of the first usable road after it (`after`, its id; "" when none). `lanes` answers piece(id) (lanes.gd or a test double); usable(piece) -> bool.
static func exits_of(lanes: Object, lane_id: String, usable: Callable) -> Array:
	var out := []
	var cur: Dictionary = lanes.piece(lane_id)
	if cur.is_empty():
		return out
	for id: Variant in cur.get("next", []):
		var q: Dictionary = lanes.piece(str(id))
		if q.is_empty() or str(q.get("kind", "")) != "path" or not usable.call(q):
			continue
		var pts := PackedVector3Array(q.pts)
		var after := ""
		for nid: Variant in q.get("next", []):
			var n: Dictionary = lanes.piece(str(nid))
			if n.is_empty() or not usable.call(n):
				continue
			after = str(nid)
			for p: Vector3 in n.pts:
				if pts[pts.size() - 1].distance_to(p) > 0.05:
					pts.append(p)
			break
		out.append({"id": str(id), "pts": pts, "after": after})
	return out


## The first junction on a route ahead of the car: the route's ids and its points, s_car the car's metres along the
## points. {lane (the lane piece into it), path (the route's junction path), mouthS (metres along the points to its
## mouth)}, or {} when none lies within `within` m ahead. `decided` holds the paths already decided (skipped).
static func next_junction(lanes: Object, ids: PackedStringArray, pts: PackedVector3Array, s_car: float, decided: Dictionary, within := DECIDE_M) -> Dictionary:
	for i in range(1, ids.size()):
		var q: Dictionary = lanes.piece(ids[i])
		if q.is_empty() or str(q.get("kind", "")) != "path" or decided.has(ids[i]):
			continue
		var prev: Dictionary = lanes.piece(ids[i - 1])
		if prev.is_empty() or str(prev.get("kind", "")) != "lane":
			continue
		var qp: PackedVector3Array = q.pts
		if qp.is_empty():
			continue
		var s := float(Model.project(pts, qp[0]).s)
		if s < s_car - 2.0:
			continue
		if s - s_car > within:
			return {}
		return {"lane": ids[i - 1], "path": ids[i], "mouthS": s}
	return {}
