## What the loaded lanes reach from the player (P2-1068), for the route line (gps.gd): one breadth-first walk over the
## lane graph of the loaded tiles (the lanes system, read only) from the piece the player starts on, at most LIMIT
## pieces. It answers the reached point nearest the target and whether the walk saw every piece it could reach, so the
## route line asks the router (game/ai/lane_router.gd) only for a route that exists: a router search toward a place
## it cannot reach settles the whole loaded graph once per candidate end and stalls the game.
extends RefCounted

const LaneRouter := preload("res://ai/lane_router.gd")
## Pieces walked at most (the loaded ring holds a few thousand to a few tens of thousands).
const LIMIT := 30000


## {ok, done (every reachable piece was walked), best: Vector3 (the reached lane point nearest the target), bestM (its
## plan distance to the target), walked}; ok false when there is no start piece within 40 m.
static func toward(lanes: RefCounted, from: Vector3, to: Vector3, mode: String, heading: float) -> Dictionary:
	var out := {"ok": false, "done": false, "best": Vector3.INF, "bestM": INF, "walked": 0}
	var ok := func(p: Dictionary) -> bool: return str(p.kind) == "lane" and LaneRouter.usable(p, mode)
	var start: Dictionary = lanes.closest(from.x, from.y, from.z, 40.0, ok, 4.0)
	if start.is_empty():
		start = lanes.closest(from.x, from.y, from.z, 40.0, ok)
	if start.is_empty():
		return out
	if mode != "foot" and is_finite(heading) and absf(wrapf(float(start.heading) - heading, -PI, PI)) > PI / 3.0:
		var aligned := func(p: Dictionary) -> bool:
			if not ok.call(p):
				return false
			var q: Dictionary = lanes.closest_on(p.id, from.x, from.y, from.z)
			return not q.is_empty() and absf(wrapf(float(q.heading) - heading, -PI, PI)) <= PI / 3.0
		var s2: Dictionary = lanes.closest(from.x, from.y, from.z, 40.0, aligned)
		if not s2.is_empty():
			start = s2
	out.ok = true
	var both := mode == "foot"
	var to2 := Vector2(to.x, to.z)
	var seen := {str(start.id): true}
	var queue: Array[String] = [str(start.id)]
	var head := 0
	while head < queue.size():
		if head >= LIMIT:
			out.walked = head
			return out
		var id: String = queue[head]
		head += 1
		var p: Dictionary = lanes.piece(id)
		var pts: PackedVector3Array = p.get("pts", PackedVector3Array())
		if str(p.get("kind", "")) == "lane" and pts.size() >= 2:
			# P2-1149: of the start piece only its end counts (in a vehicle): its start lies behind the player, and an
			# interim route to it ran back down the piece the wrong way (M02 at the CP stand: 50 m south, behind the auto)
			var ends := [pts[pts.size() - 1]] if head == 1 and not both else [pts[0], pts[pts.size() - 1]]
			for q: Vector3 in ends:
				var d := Vector2(q.x, q.z).distance_to(to2)
				if d < float(out.bestM):
					out.bestM = d
					out.best = q
		var links: Array = (p.get("next", []) as Array).duplicate()
		if both:
			links.append_array(p.get("back", []))
		for n: Variant in links:
			var nid := str(n)
			if seen.has(nid):
				continue
			var nq: Dictionary = lanes.piece(nid)
			if nq.is_empty() or not LaneRouter.usable(nq, mode):
				continue
			seen[nid] = true
			queue.append(nid)
	out.walked = head
	out.done = true
	return out
