## What the current camera sees of the street's things (P2-432; the debug hook traffic('seen'), docs/GAME_HOOKS.md):
## the parked vehicles of the plot pass (their boxes, collision layer 2) and the street dressing props (their bodies,
## layer 1). A thing counts as seen when the middle of its box is inside the camera's frustum, within `reach` m, inside
## `ring_km` (game km of the signed road map) when one is given, and the first thing a ray from the camera to that
## middle hits is its own box (or nothing: the see-through frame of a stall). So an auto behind another auto of its
## rank is hidden, as it is in the picture. Read only: it moves nothing.
extends RefCounted

const PARKED_LAYER := 2
const WORLD_LAYER := 1


static func seen(city: Node, o: Dictionary) -> Dictionary:
	var cam := city.get_viewport().get_camera_3d()
	if cam == null:
		return {"ok": false, "reason": "no camera"}
	var reach := float(o.get("reach", 120.0))
	var want := PackedStringArray()
	for k: Variant in o.get("kinds", []):
		want.append(str(k))
	var off_a: Array = city.index.raw.get("offset", [0.0, 0.0])
	var ring := PackedVector2Array()
	for q: Array in o.get("ring_km", []):
		ring.append(Vector2(float(q[0]) * 1000.0 + float(off_a[0]), -float(q[1]) * 1000.0 + float(off_a[1])))
	var space: PhysicsDirectSpaceState3D = (city as Node3D).get_world_3d().direct_space_state
	var from := cam.global_position
	# [kind, body rid, shape index, middle]
	var cands := []
	if bool(o.get("parked", true)) and city.plots != null:
		var parked: Array = city.plots.parked_near(from.x, from.z, reach + 4.0)
		var q := PhysicsShapeQueryParameters3D.new()
		var sphere := SphereShape3D.new()
		sphere.radius = reach
		q.shape = sphere
		q.transform = Transform3D(Basis.IDENTITY, from)
		q.collision_mask = PARKED_LAYER
		for hit: Dictionary in space.intersect_shape(q, 2048):
			var rid: RID = hit.rid
			if PhysicsServer3D.body_get_mode(rid) != PhysicsServer3D.BODY_MODE_STATIC:
				continue
			var mid := _middle(rid, int(hit.shape))
			var pk := _parked_at(parked, mid)
			cands.append([str(pk[0]) if pk.size() > 0 else "", rid, int(hit.shape), mid, bool(pk[3]) if pk.size() > 3 else null, str(pk[4]) if pk.size() > 4 else ""])
	if bool(o.get("dressing", true)) and city.dressing != null:
		for rid: RID in city.dressing.body_rids():
			for i in PhysicsServer3D.body_get_shape_count(rid):
				var mid := _middle(rid, i)
				if from.distance_to(mid) <= reach:
					cands.append([city.dressing.kind_at(rid, i), rid, i, mid])
	var skip: Array[RID] = []
	if city.dressing != null:
		skip = city.dressing.sight_skip_rids()
	var by := {}
	var list := []
	var hidden := 0
	for c: Array in cands:
		var kind := str(c[0])
		if not want.is_empty() and not want.has(kind):
			continue
		var mid: Vector3 = c[3]
		if not ring.is_empty() and not Geometry2D.is_point_in_polygon(Vector2(mid.x, mid.z), ring):
			continue
		if from.distance_to(mid) > reach or not cam.is_position_in_frustum(mid):
			continue
		var ray := PhysicsRayQueryParameters3D.create(from, mid, WORLD_LAYER | PARKED_LAYER)
		ray.exclude = skip
		var hit := space.intersect_ray(ray)
		var clear := hit.is_empty() or ((hit.rid as RID) == (c[1] as RID) and int(hit.shape) == int(c[2]))
		if not clear:
			hidden += 1
			continue
		by[kind] = int(by.get(kind, 0)) + 1
		var item := {"kind": kind, "pos": [snappedf(mid.x, 0.01), snappedf(mid.y, 0.01), snappedf(mid.z, 0.01)], "m": snappedf(from.distance_to(mid), 0.1)}
		# (P2-775) a parked auto: whether its driver sits in it
		if c.size() > 4 and c[4] != null and kind == "auto":
			item["driver"] = c[4]
		# (P2-454) a parked vehicle: the vehicle set id it is drawn with ("" for a stand-in)
		if c.size() > 5 and str(c[5]) != "":
			item["model"] = c[5]
		list.append(item)
	return {"ok": true, "seen": list.size(), "hidden": hidden, "byKind": by, "list": list, "reach": reach}


## The middle of one shape of a body, world metres.
static func _middle(rid: RID, shape: int) -> Vector3:
	var xf: Transform3D = PhysicsServer3D.body_get_state(rid, PhysicsServer3D.BODY_STATE_TRANSFORM)
	return (xf * PhysicsServer3D.body_get_shape_transform(rid, shape)).origin


## The parked vehicle entry ([kind, x, z, driver, model]) whose place is nearest a box's middle (within 1.5 m), [] when none is.
static func _parked_at(parked: Array, mid: Vector3) -> Array:
	var best := []
	var d := 1.5
	for p: Array in parked:
		var e := Vector2(float(p[1]) - mid.x, float(p[2]) - mid.z).length()
		if e < d:
			d = e
			best = p
	return best
