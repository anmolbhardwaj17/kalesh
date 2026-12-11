## The life metric of a traffic zone (P2-161; the debug hook traffic('life') and traffic('view'), docs/GAME_HOOKS.md):
## what stands parked and what moves, counted in the game as it is drawn. Read only: it moves nothing.
##   parked(city, zone id): the parked vehicles the plot pass draws (game/world/systems/plot_dress.gd parked_near)
##     inside the zone's metric rings (game/data/traffic/zones.json metrics.rings_km), by kind, with each one's place,
##     whether its middle lies in a moving lane, and for the two-wheelers the rows they stand in; with `kind` (P2-653)
##     also `list`, every parked vehicle of that kind within the zone radius as [x, z] (shots of a rank);
##   in_view(city, reach): the traffic agents the current camera sees: inside its frustum, within `reach` metres,
##     with a clear ray to the body's middle (the rule GOLDEN_STREET.md gives for people); (P2-1112) standMaxS and
##     standAt: the longest any of them has stood (its wait) and who; (P2-1155) standId its agent id (traffic('chain'));
##     (P2-1139) on the space ledger reqAgeMaxS, reqAgeAt and reqAgeId: the longest any of them has waited on its open
##     junction request (now less its ask time, traffic_jx_order.gd req_age: a creep does not reset it, a.wait does);
##   req_age_fail(age, bar): the request age check of harness/verify/scripts/traffic_ring.js (param reqAgeS): its
##     failure text when `age` is over `bar`, else "".
extends RefCounted

const Zone := preload("res://ai/traffic_zone.gd")
const LaneRouter := preload("res://ai/lane_router.gd")
const JxOrder := preload("res://ai/traffic_jx_order.gd")
## Two-wheelers this near each other stand in one row, metres.
const ROW_M := 1.7
const TWO_WHEELERS := ["scooter", "moto"]
const CARS := ["hatch", "sedan", "suv", "taxi", "van"]


static func parked(city: Node, zone_id: String, kind := "") -> Dictionary:
	var z: Dictionary = Zone.zones().get(zone_id, {})
	if z.is_empty() or city.plots == null:
		return {"ok": false, "reason": "no zone %s or no plot pass" % zone_id}
	var off_a: Array = city.index.raw.get("offset", [0.0, 0.0])
	var off := Vector2(float(off_a[0]), float(off_a[1]))
	var c := Zone.km_world(z.centre_km, off)
	var m: Dictionary = z.get("metrics", {})
	var rings := {}
	for name: String in m.get("rings_km", {}):
		var ring := PackedVector2Array()
		for q: Array in m.rings_km[name]:
			var w := Zone.km_world(q, off)
			ring.append(Vector2(w.x, w.z))
		rings[name] = ring
	var out := {"ok": true, "zone": zone_id, "corridorM": float(m.get("corridor_m", 100.0)), "rings": {}, "inLane": [], "rows": []}
	var all: Array = city.plots.parked_near(c.x, c.z, float(z.get("radius", 400.0)))
	if kind != "":
		out.list = []
		for p: Array in all:
			if str(p[0]) == kind:
				# (P2-775) a third field: 1 when a driver sits in it (a parked auto), 0 when not
				out.list.append([snappedf(float(p[1]), 0.01), snappedf(float(p[2]), 0.01), 1 if p.size() > 3 and bool(p[3]) else 0])
	var lanes: RefCounted = city.lanes
	for name: String in rings:
		var by := {}
		var bikes: Array = []
		for p: Array in all:
			var at := Vector2(float(p[1]), float(p[2]))
			if not Geometry2D.is_point_in_polygon(at, rings[name]):
				continue
			by[str(p[0])] = int(by.get(str(p[0]), 0)) + 1
			if str(p[0]) in TWO_WHEELERS:
				bikes.append(at)
			if name == "corridor" or name == "chowk_inside":
				# its middle inside a moving lane (a lane piece or a junction path at grade)?
				var hit: Dictionary = lanes.closest(at.x, 0.0, at.y, 6.0, func(q: Dictionary) -> bool: return int(q.layer) == 0)
				if not hit.is_empty() and float(hit.d) < float(lanes.piece(hit.id).width) * 0.5:
					out.inLane.append({"kind": p[0], "x": at.x, "z": at.y, "piece": hit.id, "ring": name})
		var two := 0
		var cars := 0
		for k: String in by:
			two += int(by[k]) if k in TWO_WHEELERS else 0
			cars += int(by[k]) if k in CARS else 0
		out.rings[name] = {"byKind": by, "twoWheelers": two, "cars": cars}
		if name == "market":
			out.rows = _rows(bikes)
	return out


## Sizes of the rows the two-wheelers stand in: groups whose members each have a neighbour within ROW_M.
static func _rows(pts: Array) -> Array:
	var group := []
	group.resize(pts.size())
	group.fill(-1)
	var sizes := []
	for i in pts.size():
		if int(group[i]) >= 0:
			continue
		var stack := [i]
		group[i] = sizes.size()
		var n := 0
		while not stack.is_empty():
			var a: int = stack.pop_back()
			n += 1
			for b in pts.size():
				if int(group[b]) < 0 and (pts[a] as Vector2).distance_to(pts[b]) <= ROW_M:
					group[b] = sizes.size()
					stack.append(b)
		sizes.append(n)
	sizes.sort()
	return sizes


static func in_view(city: Node, reach: float) -> Dictionary:
	var traffic: Node = city.traffic
	var cam := city.get_viewport().get_camera_3d()
	if cam == null:
		return {"ok": false, "reason": "no camera"}
	var space: PhysicsDirectSpaceState3D = (city as Node3D).get_world_3d().direct_space_state
	var from := cam.global_position
	var by := {}
	var seen := 0
	var rolling := 0
	var hidden := 0
	# (P2-1112) the longest any body in view has stood (a.wait, s), and who
	var stand := 0.0
	var stand_at := ""
	var stand_id: Variant = null
	# (P2-1139) the longest open junction request of a body in view (the ring on the space ledger only)
	var jn: RefCounted = (traffic.opts.get("ls", {}) as Dictionary).get("jn", null)
	var age := 0.0
	var age_at := ""
	var age_id: Variant = null
	for a: Dictionary in traffic.agents:
		if not bool(a.vis):
			continue
		var mid: Vector3 = (a.p as Vector3) + Vector3.UP * 1.0
		if from.distance_to(mid) > reach or not cam.is_position_in_frustum(mid):
			continue
		# layer 1: the world's colliders (buildings, walls, ground), never a vehicle
		var ray := PhysicsRayQueryParameters3D.create(from, mid, 1)
		if not space.intersect_ray(ray).is_empty():
			hidden += 1
			continue
		seen += 1
		if float(a.speed) > 0.5:
			rolling += 1
		if float(a.get("wait", 0.0)) > stand:
			stand = float(a.wait)
			stand_at = "%s %s on %s" % [a.id, a.kind, a.piece]
			stand_id = a.id
		var ra := JxOrder.req_age(jn, a.id, float(traffic.now)) if jn != null else 0.0
		if ra > age:
			age = ra
			age_at = "%s %s on %s asking %s" % [a.id, a.kind, a.piece, (jn.reqs as Dictionary)[a.id].path]
			age_id = a.id
		var cls := str((a.k as Dictionary).get("class", a.kind))
		by[cls] = int(by.get(cls, 0)) + 1
	return {"ok": true, "inView": seen, "rolling": rolling, "hidden": hidden, "byKind": by, "reach": reach, "alive": traffic.agents.size(),
		"standMaxS": snappedf(stand, 0.1), "standAt": stand_at, "standId": stand_id,
		"reqAgeMaxS": snappedf(age, 0.1) if jn != null else null, "reqAgeAt": age_at, "reqAgeId": age_id}


## (P2-1139) The request age check (traffic_ring.js param reqAgeS, default 30 s): the failure text when a body's open
## junction request is over `bar` seconds old, else "".
static func req_age_fail(age: float, bar: float, at := "") -> String:
	return "a body in view waited %.1f s on its junction request, over %.0f s (%s)" % [age, bar, at] if age > bar else ""
