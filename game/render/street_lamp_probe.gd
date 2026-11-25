## The debug side of the street lamp night rig (game/render/street_lamps.gd; split out in P2-164): the A/B and tuning
## of stream('lamps', opts) (docs/GAME_HOOKS.md) and the pool listing and sight test the golden street's pool contrast
## check reads (harness/verify/scripts/golden_pd01_pools.js, tools/look/pool_contrast.mjs). Static; `rig` is the
## StreetLamps node (its fields are read and set by name).
extends RefCounted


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
	var out := {"ab": ab.duplicate(), "tune": tune.duplicate(), "stats": (rig.get("stats") as Dictionary).duplicate(), "pools": pools(rig)}
	if o.get("seen") is Array:
		var vis: Array = []
		for q: Variant in o.seen:
			vis.append(q is Array and (q as Array).size() == 3 and seen(rig, Vector3(float(q[0]), float(q[1]), float(q[2]))))
		out["seen"] = vis
	return out


## The pools of the lit pole and mast heads within 120 m of the camera: per head its position, the point under its aim
## on the ground (world metres), 1 when a zone's blueprint placed it, 1 when it has a real light now and 1 when the
## camera sees the pool point (seen()), [[hx, hy, hz], [px, py, pz], fixed, lit, seen].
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
	for i in heads.size():
		if rng[i] > 0.0 or e[i] <= 0.0 or (cam != null and heads[i].distance_to(cam.global_position) > 120.0):
			continue
		var h := heads[i]
		var a := aims[i]
		var drop := maxf(h.y - pool[i].z, 0.5)
		var p := Vector3(h.x, pool[i].z, h.z) + Vector3(a.x, 0.0, a.z) * (drop / maxf(-a.y, 0.2))
		out.append([[snappedf(h.x, 0.01), snappedf(h.y, 0.01), snappedf(h.z, 0.01)], [snappedf(p.x, 0.01), snappedf(p.y, 0.01), snappedf(p.z, 0.01)],
			1 if i in fixed else 0, 1 if light_of.has(i) else 0, 1 if seen(rig, p) else 0])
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
