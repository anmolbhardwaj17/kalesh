## The body pack probes of the hook car(cmd) (P2-329, game/debug/car_probe.gd hands these on; the assembled body of
## game/vehicles/platform/assembler.gd). Read only apart from what a player could do with the car: open a door, the
## bonnet or the tailgate, work the light switches.
##   body                 the pack (id, source, body_pack_check), the drawn body's triangles and draw calls, the whole
##                        car's draw calls (every visible surface under Lean: body, glass, parts apart, running gear,
##                        exhaust), the arches against the wheel centres, the collision shapes (the box is gone) and
##                        the hull fit: for every skin vertex of a part in a hull, a ray in along its normal against the
##                        car's own shapes gives the gap from the body surface to the hull
##   open {part, amount}  a hinged part to amount 0..1 (0 shuts it); answers the hinge report and the draw calls
##   lamps {low, high, hazard, fog}  the light switches; answers the lamp states
## No class_name: loaded by path.
extends RefCounted

const BodyPack := preload("res://vehicles/platform/body_pack.gd")
## The ray of the hull fit starts this far out along a vertex's normal and ends this far behind it.
const RAY_OUT := 0.3
const RAY_IN := 0.1
## The drawn skin as a temporary collider on this layer (nothing else uses it), so a vertex buried under another part
## (a glass edge inside its pillar) is told from a skin vertex the eye sees along its normal.
const SKIN_LAYER := 1 << 19
const SKIN_TOL := 0.003


static func kit_of(v: Node) -> RefCounted:
	return v.get("body_kit") if v != null else null


## Every visible surface under the vehicle's Lean node: the car's draw calls (before shadows).
static func car_draw_calls(v: Node) -> Dictionary:
	var lean: Node3D = (v as Node3D).get_node("Lean")
	var calls := 0
	var by := {}
	for n in lean.find_children("*", "GeometryInstance3D", true, false):
		var g := n as GeometryInstance3D
		if not g.is_visible_in_tree():
			continue
		var k := 1
		if g is MeshInstance3D:
			k = (g as MeshInstance3D).mesh.get_surface_count() if (g as MeshInstance3D).mesh != null else 0
		calls += k
		var top := str(lean.get_path_to(g)).get_slice("/", 0)
		by[top] = int(by.get(top, 0)) + k
	return {"drawCalls": calls, "byNode": by}


static func body_report(v: Node, tree: SceneTree) -> Dictionary:
	var kit := kit_of(v)
	var pack: Dictionary = kit.pack
	var lean: Node3D = (v as Node3D).get_node("Lean")
	var out := {"pack": pack.id, "source": pack.source, "check": kit.check, "body": kit.stats(), "car": car_draw_calls(v)}
	# the arches: each arch mount against its wheel centre (the drawn hub and the physics wheel), in the car's frame
	var tune: Resource = v.tune
	var rep: Dictionary = tune.get_meta("platform_fit")
	var up := [float(rep.arch.front.centreUpM), float(rep.arch.front.centreUpM), float(rep.arch.rear.centreUpM), float(rep.arch.rear.centreUpM)]
	var names := ["arch_fl", "arch_fr", "arch_rl", "arch_rr"]
	var rows := []
	var worst := 0.0
	var inv := lean.global_transform.affine_inverse()
	for i in 4:
		var m: Dictionary = kit.mount(names[i])
		var arch: Vector3 = m.pos
		var hub: Vector3 = inv * (v.rig.hubs[i] as Node3D).global_position
		var w: Array = tune.wheels[i]
		var phys: Vector3 = Vector3(float(w[0]), float(w[1]), float(w[2])) - Vector3(0, float(v.susp_len[i]), 0) - lean.position
		var d := arch - hub
		var dy := d.y - float(up[i])
		var mm := Vector3(d.x, dy, d.z) * 1000.0
		worst = maxf(worst, mm.length())
		rows.append({"arch": names[i], "archCentre": _v(arch), "wheelCentre": _v(hub), "physicsWheel": _v(phys),
			"alongMm": snappedf(mm.z, 0.01), "acrossMm": snappedf(mm.x, 0.01), "heightOverWheelM": snappedf(d.y, 0.0001),
			"designUpM": up[i], "heightErrMm": snappedf(mm.y, 0.01), "errMm": snappedf(mm.length(), 0.01)})
	out["arches"] = {"rows": rows, "worstMm": snappedf(worst, 0.01),
		"note": "the arch circle is drawn round the wheel at full bump (body_needs: no arch_centre_up_m), so its centre sits designUpM over the wheel centre at ride; errMm is the arch centre against the wheel centre plus that"}
	var shapes := []
	var has_box := false
	for c in v.get_children():
		if c is CollisionShape3D:
			shapes.append({"name": str(c.name), "shape": (c as CollisionShape3D).shape.get_class(),
				"points": (c.shape as ConvexPolygonShape3D).points.size() if c.shape is ConvexPolygonShape3D else 0})
			if c.shape is BoxShape3D:
				has_box = true
	out["collider"] = {"shapes": shapes, "boxGone": not has_box}
	out["hulls"] = await hull_fit(v, kit, tree)
	return out


## The gap from the body's skin to the hulls along each skin vertex's normal (the car's own shapes, layer 2). A skin
## vertex is one the ray from outside meets first on the drawn parts of the hulls (a temporary collider of their
## faces); a vertex whose outward normal runs into the hulls within RAY_OUT is an inner face (inside the car, or into
## a hollow the convex hull spans, as a wheel opening), one whose ray meets another part first is buried; neither is
## measured.
static func hull_fit(v: Node, kit: RefCounted, tree: SceneTree) -> Dictionary:
	var pack: Dictionary = kit.pack
	var lean: Node3D = (v as Node3D).get_node("Lean")
	var xf := lean.global_transform
	var space := (v as Node3D).get_world_3d().direct_space_state
	var off0: Vector3 = kit.offset
	var faces := PackedVector3Array()
	for id: String in pack.order:
		if str(pack.parts[id].hull) == "":
			continue
		var l0: Dictionary = pack.parts[id].levels[0]
		var vv: PackedVector3Array = l0.verts
		for i: int in l0.idx:
			faces.append(xf * (vv[i] + off0))
	var skin := StaticBody3D.new()
	skin.name = "SkinProbe"
	skin.collision_layer = SKIN_LAYER
	skin.collision_mask = 0
	var scs := CollisionShape3D.new()
	var ssh := ConcavePolygonShape3D.new()
	ssh.backface_collision = true
	ssh.set_faces(faces)
	scs.shape = ssh
	skin.add_child(scs)
	tree.current_scene.add_child(skin)
	await tree.physics_frame
	await tree.physics_frame
	var sray := PhysicsRayQueryParameters3D.new()
	sray.collision_mask = SKIN_LAYER
	var buried := 0
	var ray := PhysicsRayQueryParameters3D.new()
	ray.collision_mask = 2
	ray.hit_from_inside = false
	var pt := PhysicsPointQueryParameters3D.new()
	pt.collision_mask = 2
	var worst := 0.0
	var worst_at := {}
	var sampled := 0
	var inner := 0
	var missed := []
	var by_part := {}
	var off: Vector3 = kit.offset
	for id: String in pack.order:
		var p: Dictionary = pack.parts[id]
		if str(p.hull) == "":
			continue
		var l: Dictionary = p.levels[0]
		var vs: PackedVector3Array = l.verts
		var ns: PackedVector3Array = l.norms
		var pw := 0.0
		for i in vs.size():
			var w: Vector3 = xf * (vs[i] + off)
			var n := (xf.basis * ns[i]).normalized()
			var start: Vector3 = w + n * RAY_OUT
			# a face whose outward normal runs into the hulls faces into the car or into a hollow the hull spans (a
			# wheel opening): not skin the hull must hug
			var into := false
			for d: float in [0.03, 0.1, 0.2, RAY_OUT]:
				pt.position = w + n * d
				if not _own(space.intersect_point(pt, 4), v).is_empty():
					into = true
					break
			if into:
				inner += 1
				continue
			sray.from = start
			sray.to = w - n * 0.002
			var sh := space.intersect_ray(sray)
			if not sh.is_empty() and (sh.position as Vector3).distance_to(w) > SKIN_TOL:
				buried += 1
				continue
			ray.from = start
			ray.to = w - n * RAY_IN
			var hit := space.intersect_ray(ray)
			if hit.is_empty() or hit.collider != v:
				if missed.size() < 8:
					missed.append({"part": id, "at": _v(w)})
				sampled += 1
				worst = maxf(worst, RAY_IN)
				continue
			sampled += 1
			# positive: the hull stands out of the skin; negative: the skin is outside the hull
			var gap: float = ((hit.position as Vector3) - w).dot(n)
			pw = maxf(pw, absf(gap))
			if absf(gap) > worst:
				worst = absf(gap)
				worst_at = {"part": id, "at": _v(w), "gapM": snappedf(gap, 0.0001)}
		by_part[id] = snappedf(pw, 0.0001)
	tree.current_scene.remove_child(skin)
	skin.free()
	return {"maxGapM": snappedf(worst, 0.0001), "worstAt": worst_at, "sampled": sampled, "innerFaces": inner, "buried": buried,
		"missed": missed, "byPart": by_part}


static func _own(hits: Array, v: Node) -> Array:
	return hits.filter(func(h: Dictionary) -> bool: return h.collider == v)


static func open(v: Node, o: Dictionary, tree: SceneTree) -> Dictionary:
	var kit := kit_of(v)
	var r: Dictionary = kit.open(str(o.get("part", "door_fl")), float(o.get("amount", 1.0)))
	if r.has("error"):
		return r
	for i in 2:
		await tree.process_frame
	r["body"] = kit.stats()
	r["car"] = car_draw_calls(v)
	# the part and the parts on it are masked out of the merged meshes while it is apart
	var masked := true
	for id: String in [r.part] + (r.get("withParts", []) as Array):
		masked = masked and (id in kit.hidden_ids()) == bool(r.apart)
	r["maskedInMerged"] = masked
	return r


static func lamps(v: Node, o: Dictionary) -> Dictionary:
	var kit := kit_of(v)
	return kit.set_lamps(o) if not o.is_empty() else kit.lamps()


static func _v(p: Vector3) -> Array:
	return [snappedf(p.x, 0.0001), snappedf(p.y, 0.0001), snappedf(p.z, 0.0001)]
