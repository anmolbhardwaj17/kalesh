## The body pack (P2-329, game/vehicles/platform/body_pack.gd, assembler.gd, packs/mule_suv.gd): body_pack_check
## passes on the mule_suv fixture and fails with a named reason on four broken copies (a missing bonnet, a pivot
## outside its part, a part over its triangle budget, an invalid class); the fixture's parts carry their CUSTOM0 ids;
## the assembler puts one body and one glass mesh on the suv_mule chassis, swaps the box collider for two hulls, makes
## a door its own node about its hinge (the hinge line stays put, the part leaves the merged mesh through the mask)
## and shuts it back to the merged draw calls.
extends RefCounted

const PlatformCars := preload("res://vehicles/platform/platform_cars.gd")
const BodyPack := preload("res://vehicles/platform/body_pack.gd")
const Vehicle := preload("res://vehicles/vehicle.gd")

var t
var tree: SceneTree


func _ctx() -> Dictionary:
	var rep: Dictionary = PlatformCars.build("suv_mule").report
	return {"frontAxleZ": float(rep.hardpoints.frontAxleZ), "tyreR": float(rep.ride.tyreRadiusM),
		"archUpF": float(rep.arch.front.centreUpM), "archUpR": float(rep.arch.rear.centreUpM)}


func _pack() -> Dictionary:
	return BodyPack.load_id("mule_suv", _ctx())


## A deep copy whose parts can be changed without touching the cached pack.
func _copy(p: Dictionary) -> Dictionary:
	var c := p.duplicate()
	c.parts = (p.parts as Dictionary).duplicate()
	for id: String in c.parts:
		c.parts[id] = (c.parts[id] as Dictionary).duplicate(true)
	return c


func _has(errs: Array, prefix: String) -> bool:
	return errs.any(func(e: String) -> bool: return e.begins_with(prefix))


func test_mule_pack_passes_the_check() -> void:
	var p := _pack()
	var r := BodyPack.check(p)
	t.ok(r.ok, "body_pack_check passes on mule_suv (%s)" % [r.errors])
	t.ok(int(r.stats.parts) >= 50, "a five door SUV's parts (%d)" % r.stats.parts)
	t.less(float(r.stats.tris), float(BodyPack.CAR_TRIS) + 0.5, "the pack within the player's car budget (%d)" % r.stats.tris)
	for id: String in ["bumper_f", "bumper_r", "bonnet", "door_fl", "door_fr", "door_rl", "door_rr", "tailgate", "wing_fl",
			"wing_fr", "quarter_l", "quarter_r", "roof", "sill_l", "sill_r", "glass_screen", "glass_rear", "glass_door_fl",
			"lamp_head_l", "lamp_tail_r", "lamp_fog_l", "mirror_l", "grille", "plate_f", "plate_r", "interior", "wipers"]:
		t.ok((p.parts as Dictionary).has(id), "the fixture has %s" % id)
	# every vertex carries its part's id; glass, lamps and the hinge line carry no dent weight
	for id: String in p.order:
		var part: Dictionary = p.parts[id]
		var cu: PackedByteArray = part.levels[0].custom
		t.ok(cu[0] == int(part.idx), "%s vertices carry part id %d" % [id, part.idx])
		if bool(part.glass) or id.begins_with("lamp_"):
			var dent := 0
			for i in cu.size() / 4:
				dent = maxi(dent, cu[i * 4 + 1])
			t.ok(dent == 0, "%s carries no dent weight (%d)" % [id, dent])
	var door: Dictionary = p.parts.door_fl
	var pv: Vector3 = door.mount.pivot
	var ax: Vector3 = door.mount.axis
	var on_hinge := 0
	for i in (door.levels[0].verts as PackedVector3Array).size():
		var q: Vector3 = door.levels[0].verts[i] - pv
		if (q - ax * q.dot(ax)).length() < 0.001:
			on_hinge += 1
			t.ok(door.levels[0].custom[i * 4 + 1] == 0, "a door vertex on the hinge line carries no dent weight")
	t.ok(on_hinge >= 4, "the door's hinge line runs along its vertices (%d)" % on_hinge)


func test_broken_packs_fail_with_named_reasons() -> void:
	var p := _pack()
	var a := _copy(p)
	(a.parts as Dictionary).erase("bonnet")
	var ra := BodyPack.check(a)
	t.ok(not ra.ok and _has(ra.errors, "pack_missing_part:bonnet"), "a missing bonnet: pack_missing_part:bonnet (%s)" % [ra.errors])
	var b := _copy(p)
	b.parts.door_fl.mount.pivot = (b.parts.door_fl.mount.pivot as Vector3) + Vector3(-0.6, 0.0, 0.0)
	var rb := BodyPack.check(b)
	t.ok(not rb.ok and _has(rb.errors, "pack_pivot_outside:door_fl"), "a pivot outside its part: pack_pivot_outside:door_fl (%s)" % [rb.errors])
	var c := _copy(p)
	c.parts.grille.budget = 20
	var rc := BodyPack.check(c)
	t.ok(not rc.ok and _has(rc.errors, "pack_part_over_budget:grille"), "a part over its budget: pack_part_over_budget:grille (%s)" % [rc.errors])
	var d := _copy(p)
	var uv: PackedVector2Array = (d.parts.roof.levels[0].uv2s as PackedVector2Array).duplicate()
	uv[0] = Vector2(13.0, 1.0)
	d.parts.roof.levels[0].uv2s = uv
	var rd := BodyPack.check(d)
	t.ok(not rd.ok and _has(rd.errors, "pack_bad_class:roof:13"), "an invalid class: pack_bad_class:roof:13 (%s)" % [rd.errors])
	# each broken copy fails only for its own fault
	for pair: Array in [[ra, "pack_missing_part:bonnet"], [rb, "pack_pivot_outside:door_fl"], [rc, "pack_part_over_budget:grille"], [rd, "pack_bad_class:roof"]]:
		t.ok((pair[0].errors as Array).size() == 1, "only %s (%s)" % [pair[1], pair[0].errors])
	t.ok(BodyPack.check(p).ok, "the cached pack is untouched by the broken copies")


func test_assembler_on_the_mule_chassis() -> void:
	var v: RigidBody3D = Vehicle.new()
	v.tune_path = PlatformCars.path_of("suv_mule")
	v.is_player = false
	tree.root.add_child(v)
	var kit: RefCounted = v.body_kit
	t.ok(kit != null, "suv_mule gets an assembled body")
	if kit == null:
		v.free()
		return
	t.ok(v.get_node_or_null("Box") == null, "the tune's box collider is gone")
	t.ok(v.get_node_or_null("HullLower") != null and v.get_node_or_null("HullUpper") != null, "two hull colliders")
	var lean: Node3D = v.get_node("Lean")
	t.ok(lean.get_node_or_null("Cabin") == null, "no box cabin under the assembled body")
	var st: Dictionary = kit.stats()
	t.ok(int(st.bodyDrawCalls) == 2, "one body and one glass surface (%d)" % st.bodyDrawCalls)
	# the arches over the wheels: along and across within 5 mm of the drawn hubs
	for i in 4:
		var arch: Vector3 = kit.mount(["arch_fl", "arch_fr", "arch_rl", "arch_rr"][i]).pos
		var hub: Vector3 = (v.rig.hubs[i] as Node3D).position
		t.less(absf(arch.z - hub.z), 0.005, "arch %d along the car over its wheel (%.4f)" % [i, arch.z - hub.z])
		t.less(absf(arch.x - hub.x), 0.005, "arch %d across over its wheel (%.4f)" % [i, arch.x - hub.x])
	var r: Dictionary = kit.open("door_fl", 1.0)
	t.ok(bool(r.apart), "the open door is its own node")
	t.less(float(r.hingeEdgeMm), 5.0, "the hinge edge stays put (%.3f mm over %d vertices)" % [r.hingeEdgeMm, r.hingeEdgeVerts])
	t.ok(int(r.hingeEdgeVerts) >= 4, "the hinge edge has vertices (%d)" % r.hingeEdgeVerts)
	t.near(float(r.angleDeg), 68.0, 0.01, "fully open at the door's limit")
	t.ok("door_fl" in kit.hidden_ids() and "glass_door_fl" in kit.hidden_ids() and "mirror_l" in kit.hidden_ids(), "the door, its glass and mirror leave the merged meshes")
	var m: Array = kit.mask()
	var ix := int(kit.pack.parts.door_fl.idx)
	t.ok((int(m[ix / 30]) >> (ix % 30)) & 1 == 1, "the door's bit is set in the part mask")
	t.ok(int(kit.stats().bodyDrawCalls) == 4, "open: body, glass, the door and its glass (%d)" % kit.stats().bodyDrawCalls)
	kit.open("door_fl", 0.0)
	t.ok(int(kit.stats().bodyDrawCalls) == 2 and kit.hidden_ids().is_empty(), "shut again: back to the merged draw calls")
	var bad: Dictionary = kit.open("roof", 1.0)
	t.ok(bad.has("error"), "a fixed part does not open")
	v.free()


## P2-451: a sliding door (mount kind `slide`, slide_mount.gd): body_pack_check takes it and names a bad one; it steps
## out over the first SLIDE_POP of the amount, then runs back along its track; the assembler makes it its own node at
## that place and shuts it back into the merged meshes.
func test_slide_mount() -> void:
	var p := _copy(_pack())
	var box: AABB = BodyPack.part_aabb(p.parts.door_rl)
	var slide := {"kind": "slide", "pivot": Vector3(box.position.x, box.position.y, box.position.z), "axis": Vector3.BACK,
		"out_m": 0.05, "side": -1.0, "travel_m": 0.7}
	p.parts.door_rl.mount = slide
	var r: Dictionary = BodyPack.check(p)
	t.ok(r.ok, "a pack with a sliding rear door passes (%s)" % [r.errors])
	var bad := slide.duplicate()
	bad.travel_m = 3.0
	p.parts.door_rl.mount = bad
	t.ok(_has(BodyPack.check(p).errors, "pack_bad_slide:door_rl"), "a track longer than 2 m is named")
	bad = slide.duplicate()
	bad.pivot = box.position + Vector3(0, 0, -1.0)
	p.parts.door_rl.mount = bad
	t.ok(_has(BodyPack.check(p).errors, "pack_pivot_outside:door_rl"), "a track start off the door is named")
	t.ok(BodyPack.slide_offset(slide, 0.0).is_zero_approx(), "shut: no move")
	t.ok(BodyPack.slide_offset(slide, 0.1).is_equal_approx(Vector3(-0.025, 0, 0)), "half way out at amount 0.1, to its own side")
	t.ok(BodyPack.slide_offset(slide, 0.2).is_equal_approx(Vector3(-0.05, 0, 0)), "fully out at SLIDE_POP, not slid yet")
	t.ok(BodyPack.slide_offset(slide, 0.6).is_equal_approx(Vector3(-0.05, 0, 0.35)), "half its travel at 0.6")
	t.ok(BodyPack.slide_offset(slide, 1.0).is_equal_approx(Vector3(-0.05, 0, 0.7)), "open: out and back by its travel")
	# the assembler: the door its own node at the slid place, shut again into the merged meshes
	var v: RigidBody3D = Vehicle.new()
	v.tune_path = PlatformCars.path_of("suv_mule")
	v.is_player = false
	tree.root.add_child(v)
	var kit: RefCounted = v.body_kit
	kit.pack = _copy(kit.pack)
	kit.pack.parts.door_rl.mount = slide
	var o: Dictionary = kit.open("door_rl", 1.0)
	t.ok(bool(o.apart) and str(o.kind) == "slide", "the open sliding door is its own node (%s)" % [o])
	t.near(float(o.slideM), 0.7, 0.0005, "it ran its whole track")
	t.near(float(o.outM), 0.05, 0.0005, "it stands out from the body")
	t.ok("door_rl" in kit.hidden_ids() and "glass_door_rl" in kit.hidden_ids(), "the door and its glass leave the merged meshes")
	var n: Node3D = kit.nodes["door_rl"]
	t.ok(n.position.is_equal_approx(kit.pivot_of("door_rl") + Vector3(-0.05, 0, 0.7)), "the node stands at the slid place")
	kit.open("door_rl", 0.0)
	t.ok(kit.hidden_ids().is_empty(), "shut again: back in the merged meshes")
	v.free()
