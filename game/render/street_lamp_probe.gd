## The debug side of the street lamp night rig (game/render/street_lamps.gd; split out in P2-164): the A/B and tuning
## of stream('lamps', opts) (docs/GAME_HOOKS.md) and the pool listing and sight test the golden street's pool contrast
## check reads (harness/verify/scripts/golden_pd01_pools.js, tools/look/pool_contrast.mjs). Static; `rig` is the
## StreetLamps node (its fields are read and set by name).
extends RefCounted

const FloodLight := preload("res://world/landmarks/flood_light.gd")


## The A/B: the light cap (at most the rig's own), and decals, halos and the street glow on or off; `tune` {key: number}
## overrides the rig's numbers (the keys of `tune`; `cap` up to LIGHT_POOL), `tune: null` puts them back; `seen`
## [[x, y, z], ...] answers whether the camera sees each ground point (P2-164). Answers {ab, tune, stats, pools[, seen]}.
static func set_ab(rig: Node, o: Dictionary) -> Dictionary:
	var tune: Dictionary = rig.get("tune")
	var ab: Dictionary = rig.get("ab")
	if o.has("tune"):
		if o.tune is Dictionary:
			for k: String in o.tune:
				if tune.has(k) and (o.tune[k] is float or o.tune[k] is int):
					tune[k] = float(o.tune[k])
		else:
			tune = rig.call("tune_defaults")
			rig.set("tune", tune)
		tune.cap = clampf(float(tune.cap), 0.0, float(rig.get_script().get_script_constant_map().get("LIGHT_POOL", 24)))
		ab.lights = mini(int(ab.lights), int(tune.cap))
		for l: SpotLight3D in rig.get("_lights"):
			l.spot_angle = float(tune.angle)
			l.spot_angle_attenuation = float(tune.k)
			l.light_specular = float(tune.spec)
		(rig.get("_range_now") as Dictionary).clear()
	if o.has("lights"):
		ab.lights = clampi(int(o.lights), 0, int(tune.cap))
	for k in ["decals", "halos", "glow"]:
		if o.has(k):
			ab[k] = bool(o[k])
	rig.call("_apply_night")
	rig.call("_pick")
	var out := {"ab": ab.duplicate(), "tune": tune.duplicate(), "stats": (rig.get("stats") as Dictionary).duplicate(), "pools": pools(rig), "masts": masts(rig)}
	# (P2-430) the trees' crowns round the zone's heads: per head [x, y, z, within 1 m of a crown (0 or 1)]
	if o.get("crowns", false):
		out["crowns"] = crowns(rig)
	# (P2-441) the landmarks' flood glare and spill on or off (the cost A/B), and their washed faces with the nearest
	# fitting of each (world metres): [[a, b, d]] per landmark id, and the fittings' lenses
	if o.has("extras"):
		FloodLight.Night.enabled = bool(o.extras)
	if o.get("floods", false):
		out["floods"] = floods(rig)
	if o.get("seen") is Array:
		var vis: Array = []
		for q: Variant in o.seen:
			vis.append(q is Array and (q as Array).size() == 3 and seen(rig, Vector3(float(q[0]), float(q[1]), float(q[2]))))
		out["seen"] = vis
	return out


## The pools of the lit pole and mast heads within 120 m of the camera: per head its position, the point under its aim
## on the ground (world metres), 1 when a zone's blueprint placed it, 1 when it has a real light now and 1 when the
## camera sees the pool point (seen()), and 1 for a deck kit lamp (P2-673): [[hx, hy, hz], [px, py, pz], fixed, lit,
## seen, deck].
static func pools(rig: Node) -> Array:
	var out: Array = []
	var cam := rig.get_viewport().get_camera_3d() if rig.is_inside_tree() else null
	var heads: Array[Vector3] = rig.get("_heads")
	var aims: Array[Vector3] = rig.get("_aim")
	var pool: Array[Vector3] = rig.get("_pool")
	var rng: Array[float] = rig.get("_range")
	var e: Array[float] = rig.get("_head_e")
	var fixed: Array[int] = rig.get("_fixed")
	var light_of: Dictionary = rig.get("_light_of")
	# (P2-673) the deck kit's heads: placed just before the zones' fixed poles (street_lamp_place.gd finish, _decks)
	var st: Dictionary = rig.get("stats")
	var d1 := int(st.get("lamps", 0)) - (int(st.get("fixed", 0)) - int(st.get("masts", 0)))
	var d0 := d1 - int(st.get("decks", 0))
	for i in heads.size():
		if rng[i] > 0.0 or e[i] <= 0.0 or (cam != null and heads[i].distance_to(cam.global_position) > 120.0):
			continue
		var h := heads[i]
		var a := aims[i]
		var drop := maxf(h.y - pool[i].z, 0.5)
		var p := Vector3(h.x, pool[i].z, h.z) + Vector3(a.x, 0.0, a.z) * (drop / maxf(-a.y, 0.2))
		out.append([[snappedf(h.x, 0.01), snappedf(h.y, 0.01), snappedf(h.z, 0.01)], [snappedf(p.x, 0.01), snappedf(p.y, 0.01), snappedf(p.z, 0.01)],
			1 if i in fixed else 0, 1 if light_of.has(i) else 0, 1 if seen(rig, p) else 0, 1 if i >= d0 and i < d1 else 0,
			(rig.get("_col") as Array)[i].to_html(false)])
	return out


## Whether the camera sees the ground point `p`: a ray from the camera to 0.15 m over it meets no world collider (layer
## 1) more than 0.8 m short of it. Leaves, which have no collider, are not counted.
static func seen(rig: Node, p: Vector3) -> bool:
	var cam := rig.get_viewport().get_camera_3d() if rig.is_inside_tree() else null
	if cam == null:
		return false
	var to := p + Vector3.UP * 0.15
	var hit := (rig as Node3D).get_world_3d().direct_space_state.intersect_ray(PhysicsRayQueryParameters3D.create(cam.global_position, to, 1))
	return hit.is_empty() or (hit.position as Vector3).distance_to(to) < 0.8


## (P2-430) The twin-arm masts within 160 m of the camera: [[foot x, y, z], [out x, z], [out2 x, z]] (world metres; out
## the arm over the road, out2 the other).
static func masts(rig: Node) -> Array:
	var out: Array = []
	var cam := rig.get_viewport().get_camera_3d() if rig.is_inside_tree() else null
	for m: Array in rig.get("mast_at"):
		var f: Vector3 = m[0]
		if cam != null and f.distance_to(cam.global_position) > 160.0:
			continue
		out.append([[snappedf(f.x, 0.01), snappedf(f.y, 0.01), snappedf(f.z, 0.01)], [snappedf((m[1] as Vector3).x, 0.001), snappedf((m[1] as Vector3).z, 0.001)], [snappedf((m[2] as Vector3).x, 0.001), snappedf((m[2] as Vector3).z, 0.001)]])
	return out


## (P2-430) The zone's lamp heads (the ones the trees keep clear of) and whether each is within 1 m of a tree crown now
## (vegetation.gd near_crowns over the trimmed trees): [[x, y, z, 0 or 1], ...].
static func crowns(rig: Node) -> Array:
	var stream: Node = rig.get("_stream")
	var veg: Variant = stream.get("vegetation") if stream != null else null
	var heads: Array[Vector3] = rig.get("_heads")
	var pts: Array = []
	for i: int in rig.get("_fixed"):
		if i < heads.size():
			pts.append(heads[i])
	var near: Array = veg.near_crowns(pts) if veg != null else []
	var out: Array = []
	for k in pts.size():
		var p: Vector3 = pts[k]
		out.append([snappedf(p.x, 0.01), snappedf(p.y, 0.01), snappedf(p.z, 0.01), 1 if k < near.size() and bool(near[k][0]) else 0])
	return out


## (P2-441) Every built landmark's washed faces (flood_light.gd faces: [a, b, distance to the nearest fitting]) and its
## fittings' lenses, in world metres: {id: {faces, fittings}}; a fitting [x, y, z, kind, pool x, pool z, pool radius].
static func floods(rig: Node) -> Dictionary:
	var out := {}
	var stream: Node = rig.get("_stream")
	var lms: Variant = stream.get("landmarks") if stream != null else null
	if lms == null:
		return out
	for id: String in (lms.entries as Dictionary):
		var e: Dictionary = lms.entries[id]
		var r: Dictionary = e.get("result", {})
		if not e.get("built", false) or (r.get("fittings", []) as Array).is_empty():
			continue
		var lm: Dictionary = e.lm
		var o := Vector3(float(lm.pos[0]), float(lm.pos[1]), float(lm.pos[2]))
		var faces: Array = []
		for f: Array in FloodLight.faces(r):
			var a: Vector3 = (f[0] as Vector3) + o
			var b: Vector3 = (f[1] as Vector3) + o
			faces.append([[snappedf(a.x, 0.1), snappedf(a.y, 0.1), snappedf(a.z, 0.1)], [snappedf(b.x, 0.1), snappedf(b.y, 0.1), snappedf(b.z, 0.1)], snappedf(float(f[2]), 0.1)])
		var fits: Array = []
		for ft: Array in r.fittings:
			var p: Vector3 = (ft[0] as Vector3) + o
			# (P2-547) and its ground pool's middle and radius (m; radius 0: no pool, its group's spill is on another)
			var aim: Vector3 = ft[1]
			var to := Vector3(aim.x, 0.0, aim.z).normalized() if Vector2(aim.x, aim.z).length() > 0.05 else Vector3.FORWARD
			var c := p + to * minf(FloodLight.POOL_TOWARD, maxf(float(ft[3]), 0.0) * 0.5)
			var pr: float = FloodLight.pool_radius(int(ft[2]), float(ft[5]) if ft.size() > 5 else 1.0) if (float(ft[4]) if ft.size() > 4 else 1.0) > 0.0 else 0.0
			fits.append([snappedf(p.x, 0.01), snappedf(p.y, 0.01), snappedf(p.z, 0.01), int(ft[2]), snappedf(c.x, 0.01), snappedf(c.z, 0.01), snappedf(pr, 0.01)])
		out[id] = {"faces": faces, "fittings": fits}
	return out
