## Breaking parts (P2-337, game/vehicles/platform/damage/): the hanging maths (hang.gd), the part record
## (part_state.gd) on the imported Bichhoo and the test saloon (three 50 km/h nose hits: the bumper hangs, still hangs,
## falls; a head lamp cracks then dies; a door pane cracks then is gone; the windscreen cracks and stays; an impact
## over several ticks counts once; the bytes come back exactly), the loose pieces' cap and fade (debris.gd), and on a
## built Bichhoo: a hanging bumper is its own node and the draw calls come back after repair(), and a saved car with a
## hanging bumper and a dead lamp loads the same.
extends RefCounted

const Hang := preload("res://vehicles/platform/damage/hang.gd")
const PartState := preload("res://vehicles/platform/damage/part_state.gd")
const Debris := preload("res://vehicles/platform/damage/debris.gd")
const DentField := preload("res://vehicles/platform/damage/dent_field.gd")
const BodyPack := preload("res://vehicles/platform/body_pack.gd")
const PlatformCars := preload("res://vehicles/platform/platform_cars.gd")
const PackImport := preload("res://vehicles/platform/pack_import.gd")
const Vehicle := preload("res://vehicles/vehicle.gd")

var t
var tree: SceneTree


func test_hang_maths() -> void:
	var s := Vector2.ZERO
	for i in 600:
		s = Hang.step(s.x, s.y, 0.2, 0.0, 60.0, 4.0, 0.0, 1.0, 1.0 / 60.0)
	t.near(s.x, 0.2, 1e-3, "a damped spring settles on its target (%.4f)" % s.x)
	s = Vector2(0.0, -3.0)
	s = Hang.step(s.x, s.y, 0.0, 0.0, 0.0, 0.0, 0.0, 1.0, 1.0 / 60.0, 0.25)
	t.ok(s.x == 0.0 and s.y > 0.0, "at its stop it bounces back (%s)" % s)
	# gravity on a bumper hanging from its right end (axis +Z) drops its left end: a positive drive
	var d := Hang.drive(Vector3(-1.8, 0.0, 0.0), Vector3.BACK, Vector3(0.0, -9.8, 0.0))
	t.ok(d > 0.0, "gravity turns the free end down (%.2f)" % d)
	# the right door (front hinge, axis up, opening positive) in a left hand turn: the car is pushed right (a specific
	# force of +x on its parts): the outer door swings open
	var door := Hang.drive(Vector3(0.0, 0.0, 0.58), Vector3.UP, Vector3(7.0, 0.0, 0.0))
	t.ok(door > 0.0, "the outer door opens in a turn (%.2f rad/s2)" % door)
	# a front hinged door: hard acceleration (the parts pushed back, +z) shuts an open door; braking (pushed forward)
	# swings it further open (decisions.md 2026-11-27 "A loose door under braking")
	var open_r := Basis(Vector3.UP, deg_to_rad(30.0)) * Vector3(0.0, 0.0, 0.58)
	t.ok(Hang.drive(open_r, Vector3.UP, Vector3(0.0, 0.0, 5.0)) < 0.0, "and shuts under acceleration")
	t.ok(Hang.drive(open_r, Vector3.UP, Vector3(0.0, 0.0, -9.0)) > 0.0, "and swings open under braking")
	var pose := Hang.pose(Vector3(1.0, 0.5, 0.0), Vector3.BACK, deg_to_rad(10.0), Vector3(0.0, 0.5, 0.0))
	t.near((pose * Vector3.ZERO).y, 0.5 - sin(deg_to_rad(10.0)), 1e-4, "the pose turns the part about its pivot")
	t.near(rad_to_deg(Hang.flap_target(39.0)), 0.0, 1e-6, "a loose bonnet stays shut under 40 km/h")
	var f70 := rad_to_deg(Hang.flap_target(70.0))
	t.ok(f70 >= 10.0 and f70 <= 35.0, "and lifts 10 to 35 degrees at 70 km/h (%.1f)" % f70)


func _pack(id: String) -> Dictionary:
	if id == "suv_bichhoo" and not PackImport.exists(id):
		return {}
	return BodyPack.load_id(id, {"frontAxleZ": -1.3, "tyreR": 0.369, "archUpF": 0.0, "archUpR": 0.0})


## The hit point on the nose: the front of the body at bumper height, the reach a 50 km/h hit with spread has.
func _nose(pk: Dictionary) -> Vector3:
	var box := BodyPack.part_aabb(pk.parts.bumper_f)
	return Vector3(-0.05, lerpf(box.position.y, box.end.y, 0.3), box.position.z)


func test_three_nose_hits() -> void:
	for id: String in ["suv_bichhoo", "test_saloon"]:
		var pk := _pack(id)
		if pk.is_empty():
			t.ok(true, "%s: no pack (skipped)" % id)
			continue
		var s := PartState.new()
		s.setup(pk, Vector3.ZERO)
		var c := _nose(pk)
		var r := DentField.radius_for(50.0, 0.35)
		var ch := s.hit(c, 50.0, r, 1)
		t.ok(s.hanging("bumper_f"), "%s: after the first hit the bumper hangs (hold %.3f)" % [id, s.parts.bumper_f.hold])
		t.ok(s.bits("lamp_head_l") == PartState.CRACKED or s.bits("lamp_head_r") == PartState.CRACKED,
			"%s: and a head lamp is cracked (%d, %d)" % [id, s.bits("lamp_head_l"), s.bits("lamp_head_r")])
		t.ok(not s.cracks.is_empty(), "%s: its crack starts where the hit was held to the lamp" % id)
		s.hit(c, 50.0, r, 2)
		t.ok(s.hanging("bumper_f"), "%s: after the second it still hangs (hold %.3f)" % [id, s.parts.bumper_f.hold])
		t.ok(s.bits("lamp_head_l") == PartState.GONE or s.bits("lamp_head_r") == PartState.GONE, "%s: and that lamp is dead" % id)
		ch = s.hit(c, 50.0, r, 3)
		t.ok(s.fallen("bumper_f"), "%s: the third takes it off (hold %.3f)" % [id, s.parts.bumper_f.hold])
		t.ok(ch.any(func(x: Dictionary) -> bool: return x.part == "bumper_f" and x.what == "fall"), "%s: as a fall change" % id)
		t.ok(s.off_car("bumper_f") and (not s.parts.has("plate_f") or s.off_car("plate_f")), "%s: the bumper and its plate are off the car" % id)


func test_one_impact_counts_once() -> void:
	var pk := _pack("test_saloon")
	var s := PartState.new()
	s.setup(pk, Vector3.ZERO)
	var c := _nose(pk)
	for kmh: float in [20.0, 35.0, 50.0]:
		s.hit(c, kmh, 0.7, 9)
	var one := float(s.parts.bumper_f.hold)
	var s2 := PartState.new()
	s2.setup(pk, Vector3.ZERO)
	s2.hit(c, 50.0, 0.7, 4)
	t.near(one, float(s2.parts.bumper_f.hold), 1.0 / 255.0, "an impact over three ticks takes its largest loss once (%.3f, %.3f)" % [one, s2.parts.bumper_f.hold])
	t.ok(s.bits("lamp_head_l") <= PartState.CRACKED, "and steps a lamp once (%d)" % s.bits("lamp_head_l"))
	t.ok(s.hit(c, 8.0, 0.7, 10).is_empty(), "a touch under 10 km/h breaks nothing")


func test_glass() -> void:
	for id: String in ["suv_bichhoo", "test_saloon"]:
		var pk := _pack(id)
		if pk.is_empty():
			continue
		var s := PartState.new()
		s.setup(pk, Vector3.ZERO)
		var pane: AABB = BodyPack.part_aabb(pk.parts.glass_door_fr)
		var at := pane.get_center()
		var ch := s.hit(at, 30.0, 0.4, -1)
		t.ok(s.bits("glass_door_fr") == PartState.CRACKED, "%s: a door pane hit cracks" % id)
		var crack: Dictionary = s.cracks.filter(func(k: Dictionary) -> bool: return k.part == "glass_door_fr")[0]
		t.ok((crack.p as Vector3).distance_to(at) < 0.002, "%s: its crack starts at the hit point" % id)
		ch = s.hit(at, 30.0, 0.4, -1)
		t.ok(s.bits("glass_door_fr") == PartState.GONE and s.off_car("glass_door_fr"), "%s: hit again it is gone" % id)
		t.ok(ch.any(func(x: Dictionary) -> bool: return x.part == "glass_door_fr" and x.what == "gone"), "%s: as a gone change (the shards)" % id)
		var sc: AABB = BodyPack.part_aabb(pk.parts.glass_screen)
		for k in 3:
			s.hit(sc.get_center() + Vector3(0.2 * float(k - 1), 0.0, 0.0), 30.0, 0.4, -1)
		t.ok(s.bits("glass_screen") == PartState.CRACKED and not s.off_car("glass_screen"), "%s: the windscreen cracks and stays" % id)
		# (the door pane's hits reach the screen's corner too)
		var own := s.cracks.filter(func(k: Dictionary) -> bool: return k.part == "glass_screen")
		t.ok(own.size() >= 3 and (own[own.size() - 1].p as Vector3).distance_to(sc.get_center() + Vector3(0.2, 0.0, 0.0)) < 0.002,
			"%s: each hit its own crack, at its point (%d)" % [id, own.size()])


func test_pack_round_trip() -> void:
	var pk := _pack("test_saloon")
	var s := PartState.new()
	s.setup(pk, Vector3(0.0, 0.0, -1.3))
	s.hit(_nose(pk) + Vector3(0.0, 0.0, -1.3), 50.0, 0.7, 1)
	s.hit((BodyPack.part_aabb(pk.parts.glass_screen).get_center()) + Vector3(0.0, 0.0, -1.3), 30.0, 0.4, 2)
	var b := s.pack()
	var s2 := PartState.new()
	s2.setup(pk, Vector3(0.0, 0.0, -1.3))
	t.ok(s2.unpack(b), "the bytes unpack")
	t.ok(JSON.stringify(s.report()) == JSON.stringify(s2.report()), "every part and crack comes back exactly (%d bytes)" % b.size())
	t.less(float(b.size()), 120.0, "a nose hit's parts pack small")


func test_debris_cap_and_fade() -> void:
	Debris.clear_all(null)
	var root := Node3D.new()
	tree.root.add_child(root)
	var first: RigidBody3D = null
	for k in 13:
		var mi := MeshInstance3D.new()
		mi.mesh = BoxMesh.new()
		var d := Debris.spawn(root, "p%d" % k, [mi], Transform3D(Basis.IDENTITY, Vector3(float(k), 2.0, 0.0)), AABB(Vector3(-0.5, -0.5, -0.5), Vector3.ONE), 1.0, Vector3.ZERO, Vector3.ZERO)
		if k == 0:
			first = d
	t.ok(Debris.live.size() == 12, "a 13th loose piece keeps 12 (%d)" % Debris.live.size())
	t.ok(not Debris.live.has(first) and first.is_queued_for_deletion(), "and the oldest is the one removed")
	var last: RigidBody3D = Debris.live[11]
	for i in roundi(29.5 * 60.0):
		last.tick(1.0 / 60.0)
	t.ok((last.get("_meshes")[0] as GeometryInstance3D).transparency > 0.0, "it fades in its last second")
	for i in 40:
		last.tick(1.0 / 60.0)
	t.ok(last.is_queued_for_deletion() and not Debris.live.has(last), "and is gone after 30 s")
	Debris.clear_all(null)
	root.queue_free()


func test_on_the_bichhoo() -> void:
	var r := PlatformCars.build("suv_bichhoo")
	if not r.ok or not PackImport.exists("suv_bichhoo"):
		t.ok(true, "suv_bichhoo: no pack (skipped)")
		return
	var v: RigidBody3D = Vehicle.new()
	v.tune_path = PlatformCars.path_of("suv_bichhoo")
	v.is_player = true
	tree.root.add_child(v)
	var d: RefCounted = v.get("damage")
	var kit: RefCounted = v.body_kit
	var calls0: int = kit.stats().bodyDrawCalls
	var box := BodyPack.part_aabb(kit.pack.parts.bumper_f)
	var nose: Vector3 = Vector3(-0.05, lerpf(box.position.y, box.end.y, 0.3), box.position.z) + (kit.offset as Vector3)
	d.hit({"local": true, "point": nose, "normal": Vector3.BACK, "kmh": 50.0, "spread": 0.35, "event": -1})
	d.hit({"local": true, "point": nose, "normal": Vector3.BACK, "kmh": 50.0, "spread": 0.35, "event": -1})
	t.ok(kit.nodes.has("bumper_f"), "a hanging bumper is its own node")
	t.ok(d.parts.swing.has("bumper_f") and float(d.parts.swing.bumper_f.target) > deg_to_rad(4.9), "turned toward its rest angle (%.1f deg)" % rad_to_deg(float(d.parts.swing.bumper_f.target)))
	var dead := (kit.glass_materials()[0] as ShaderMaterial).get_shader_parameter("part_dead") as Vector4i
	t.ok(dead != Vector4i.ZERO, "the dead lamp is in the glass material's dead mask")
	t.ok(int((kit.glass_materials()[0] as ShaderMaterial).get_shader_parameter("crack_n")) > 0, "and its lens draws its crack")
	var pool: Array = kit.lamps().pool
	t.ok(pool.all(func(p: Dictionary) -> bool: return not p.visible or float(p.energy) == 0.0) or pool.is_empty(), "its head lamp spot is dark (%s)" % [pool])
	var st: Dictionary = d.damage_state()
	t.less(float(var_to_bytes(st).size()), 400.0, "the packed state with dents, parts and wheels is under 400 bytes (%d)" % var_to_bytes(st).size())
	var rep0 := JSON.stringify(d.parts.state.report())
	d.repair()
	t.ok(kit.nodes.is_empty() and int(kit.stats().bodyDrawCalls) == calls0, "repair: no part apart, the merged draw calls (%d of %d)" % [kit.stats().bodyDrawCalls, calls0])
	t.ok(d.apply_damage_state(st), "the saved state applies")
	t.ok(JSON.stringify(d.parts.state.report()) == rep0, "and the parts come back the same")
	t.ok(kit.nodes.has("bumper_f") and absf(float(d.parts.swing.bumper_f.th) - float(d.parts.swing.bumper_f.target)) < 1e-6, "the bumper hangs again at its rest angle")
	v.free()
