## The dent field and the damage of a platform car (P2-336, game/vehicles/platform/damage/): 17 hits keep 16 dents (the
## two nearest merge); a hit within 0.6 of a radius deepens the old dent; depth never passes the part cap (the field's
## and every drawn vertex's, on the imported Bichhoo and the test saloon); glass and lamp vertices move 0 mm; a 60 km/h
## dent is at least twice a 30 km/h one; the packed state is under 400 bytes and comes back exactly; the health falls 6
## points a km/h above 10 on a car built from its build sheet, one impact over several ticks taken once; the part mask
## (P2-465) holds every part a dent moves and none far from it.
extends RefCounted

const DentField := preload("res://vehicles/platform/damage/dent_field.gd")
const BodyPack := preload("res://vehicles/platform/body_pack.gd")
const PlatformCars := preload("res://vehicles/platform/platform_cars.gd")
const PackImport := preload("res://vehicles/platform/pack_import.gd")
const Vehicle := preload("res://vehicles/vehicle.gd")

var t
var tree: SceneTree


## 17 points round a car-sized box, all over a metre apart but the first and the last (0.5 m).
static func _spots() -> Array[Vector3]:
	var out: Array[Vector3] = []
	for k in 16:
		var a := TAU * float(k) / 16.0
		out.append(Vector3(cos(a) * 3.0, 0.4 + 0.3 * float(k % 2), sin(a) * 3.0))
	out.append(out[0] + Vector3(0.0, 0.0, 0.5))
	return out


func test_seventeen_hits_keep_sixteen() -> void:
	var f := DentField.new()
	var pts := _spots()
	for k in pts.size():
		f.add(pts[k], 0.3, -pts[k].normalized(), 0.02 + 0.001 * float(k))
	t.ok(f.size() == 16, "17 hits keep %d dents (16)" % f.size())
	var near := 0
	for d: Dictionary in f.dents:
		if (d.c as Vector3).distance_to(pts[0]) < 0.45 or (d.c as Vector3).distance_to(pts[16]) < 0.45:
			near += 1
	t.ok(near == 1, "the two nearest (0.5 m apart) became one (%d dents there)" % near)
	var others := 0
	for k in range(1, 16):
		for d: Dictionary in f.dents:
			if (d.c as Vector3).distance_to(pts[k]) < 0.002:
				others += 1
	t.ok(others == 15, "the other 15 stay where they were (%d)" % others)


func test_a_near_hit_deepens_the_old_dent() -> void:
	var f := DentField.new()
	var c := Vector3(0.0, 0.6, -2.1)
	var a := f.add(c, 0.3, Vector3.BACK, 0.03)
	var b := f.add(c + Vector3(0.12, 0.0, 0.0), 0.3, Vector3.BACK, 0.02)
	t.ok(f.size() == 1, "a hit 0.12 m off (under 0.6 x 0.3) folds into the old dent (%d dents)" % f.size())
	t.ok(int(b.id) == int(a.id) and bool(b.merged), "it answers the old dent's id")
	t.ok(float(f.dents[0].depth) > 0.03 + 1e-4, "the dent deepened %.4f to %.4f m" % [0.03, float(f.dents[0].depth)])
	t.ok(float(f.dents[0].r) > 0.3, "and widened to %.3f m" % float(f.dents[0].r))
	f.add(c + Vector3(0.5, 0.0, 0.0), 0.3, Vector3.BACK, 0.02)
	t.ok(f.size() == 2, "a hit 0.5 m off is a dent of its own (%d)" % f.size())


func test_depth_grows_with_the_speed_change() -> void:
	t.ok(DentField.depth_for(3.9) == 0.0, "under 4 km/h no dent")
	var d30 := DentField.depth_for(30.0)
	var d60 := DentField.depth_for(60.0)
	t.ok(d60 >= 2.0 * d30, "60 km/h %.4f m is at least twice 30 km/h %.4f m" % [d60, d30])
	t.near(d60, DentField.DEPTH_MAX, 1e-6, "60 km/h reaches the deepest")
	t.ok(DentField.depth_for(120.0) == DentField.DEPTH_MAX, "past 60 km/h no deeper")
	var f := DentField.new()
	for k in 20:
		f.add(Vector3(0.0, 0.6, -2.1), 0.3, Vector3.BACK, DentField.DEPTH_MAX)
	t.ok(float(f.dents[0].depth) <= DentField.DEPTH_MAX + 1e-9, "20 deepest hits in one place stay at %.4f m" % float(f.dents[0].depth))


## Every vertex of a pack's player level under a deep dent field: none past its weight x CAP_M (its part's cap), glass
## and lamps 0 mm.
func _cap_and_glass(pack: Dictionary, label: String) -> void:
	var box := AABB()
	var first := true
	for id: String in pack.order:
		var b := BodyPack.part_aabb(pack.parts[id])
		box = b if first else box.merge(b)
		first = false
	var f := DentField.new()
	var c := box.get_center()
	# the deepest dents on the nose, the left side and the roof edge, and a scrape
	f.add(Vector3(c.x, box.position.y + box.size.y * 0.35, box.position.z), 0.6, Vector3.BACK, DentField.DEPTH_MAX)
	f.add(Vector3(box.position.x, box.position.y + box.size.y * 0.5, c.z), 0.7, Vector3.RIGHT, DentField.DEPTH_MAX, 1.0, Vector3.BACK)
	f.add(Vector3(box.position.x + 0.2, box.end.y, c.z), 0.7, Vector3(0.5, -0.8, 0.0), DentField.DEPTH_MAX)
	var over := 0
	var worst := 0.0
	var glass_mm := 0.0
	var lamp_mm := 0.0
	var glass_w := 0
	var moved := 0
	for id: String in pack.order:
		var l: Dictionary = pack.parts[id].levels[0]
		var vs: PackedVector3Array = l.verts
		var cu: PackedByteArray = l.custom
		var is_glass := bool(pack.parts[id].get("glass", false))
		var is_lamp := id.begins_with("lamp") or id.begins_with("lens")
		for i in vs.size():
			var w := float(cu[i * 4 + 1]) / 255.0
			var m := f.offset(vs[i], w).length()
			if m > w * DentField.CAP_M + 1e-6:
				over += 1
			worst = maxf(worst, m)
			if m > 0.0:
				moved += 1
			if is_glass:
				glass_mm = maxf(glass_mm, m * 1000.0)
				if cu[i * 4 + 1] != 0:
					glass_w += 1
			if is_lamp:
				lamp_mm = maxf(lamp_mm, m * 1000.0)
	t.ok(moved > 1000, "%s: the dents move %d vertices" % [label, moved])
	t.ok(over == 0, "%s: no vertex past its part's cap (%d over; the most %.1f mm)" % [label, over, worst * 1000.0])
	t.ok(glass_mm == 0.0 and glass_w == 0, "%s: glass vertices move %.3f mm (%d with a dent weight)" % [label, glass_mm, glass_w])
	t.ok(lamp_mm == 0.0, "%s: lamp vertices move %.3f mm" % [label, lamp_mm])


func test_cap_and_glass_on_the_bichhoo() -> void:
	if not PackImport.exists("suv_bichhoo"):
		t.ok(true, "suv_bichhoo: no pack file (skipped)")
		return
	_cap_and_glass(BodyPack.load_id("suv_bichhoo"), "suv_bichhoo")


func test_cap_and_glass_on_the_test_saloon() -> void:
	_cap_and_glass(BodyPack.load_id("test_saloon", {"frontAxleZ": -1.34, "tyreR": 0.33, "archUpF": 0.1, "archUpR": 0.11}), "test_saloon")


func test_pack_round_trip_under_400_bytes() -> void:
	var f := DentField.new()
	var pts := _spots()
	for k in 16:
		f.add(pts[k], 0.31 + 0.01 * float(k), -pts[k].normalized(), 0.013 * float(k % 9), 0.1 * float(k % 4), Vector3(0.0, 0.0, 1.0))
	var st := {"v": 1, "health": 612.5, "dents": f.pack()}
	var n := var_to_bytes(st).size()
	t.ok(n < 400, "16 dents and the health pack to %d bytes (under 400)" % n)
	var g := DentField.new()
	t.ok(g.unpack(st.dents), "the bytes unpack")
	var same := g.size() == f.size()
	for k in mini(g.size(), f.size()):
		var a: Dictionary = f.dents[k]
		var b: Dictionary = g.dents[k]
		for key in ["c", "r", "dir", "depth", "scrape", "sdir"]:
			if a[key] != b[key]:
				same = false
				t.ok(false, "dent %d %s: %s came back %s" % [k, key, a[key], b[key]])
	t.ok(same, "every dent comes back exactly (its numbers sit on the packed steps)")
	var p := Vector3(2.9, 0.5, 0.3)
	t.ok(f.offset(p, 0.7) == g.offset(p, 0.7), "and moves a vertex the same")


func test_health_and_one_dent_from_a_hit() -> void:
	var r := PlatformCars.build("suv_bichhoo")
	if not r.ok or not PackImport.exists("suv_bichhoo"):
		t.ok(true, "suv_bichhoo: no pack (skipped)")
		return
	var v: RigidBody3D = Vehicle.new()
	v.tune_path = PlatformCars.path_of("suv_bichhoo")
	v.is_player = true
	tree.root.add_child(v)
	var d: RefCounted = v.get("damage")
	t.ok(d != null, "the player's platform car with a pack has damage")
	if d == null:
		v.free()
		return
	var h0 := float(v.get("health"))
	var nose := Vector3(0.0, 0.6, -2.2)
	# one impact over three ticks: 12, then 25, then 30 km/h of speed change
	for kmh: float in [12.0, 25.0, 30.0]:
		d.hit({"local": true, "point": nose, "normal": Vector3.BACK, "kmh": kmh, "event": 7})
	t.near(h0 - float(v.get("health")), 6.0 * 20.0, 0.01, "a 30 km/h impact takes 120 health once (6 a km/h above 10)")
	t.ok(d.field.size() == 1, "and makes one dent (%d)" % d.field.size())
	t.near(float(d.field.dents[0].depth), DentField.depth_for(30.0), 1e-5, "as deep as a 30 km/h hit")
	d.hit({"local": true, "point": nose, "normal": Vector3.BACK, "kmh": 3.0, "event": 8})
	t.ok(d.field.size() == 1 and float(v.get("health")) == h0 - 120.0, "a 3 km/h touch: no dent, no loss")
	var st: Dictionary = d.damage_state()
	d.repair()
	t.ok(d.field.size() == 0 and float(v.get("health")) == h0, "repair clears it")
	t.ok(d.apply_damage_state(st) and d.field.size() == 1 and float(v.get("health")) == h0 - 120.0, "apply_damage_state brings it back")
	var mats: Array = v.body_kit.dent_materials()
	t.ok(int((mats[0] as ShaderMaterial).get_shader_parameter("dent_n")) == 1, "the body material draws 1 dent")
	_part_mask(v, d)
	v.free()


## P2-465: the part mask (dent_bake.gd part_mask, the parts that fetch their moves and shade dents) holds every part the
## field moves a vertex of, and no part of the car's rear half for a dent on the nose.
func _part_mask(v: RigidBody3D, d: RefCounted) -> void:
	var bake: RefCounted = d.get("bake")
	if bake == null:
		t.ok(false, "the player's car has a dent bake")
		return
	var mask: Vector4i = bake.part_mask(d.field)
	var mw := [mask.x, mask.y, mask.z, mask.w]
	var pk: Dictionary = v.body_kit.pack
	var off: Vector3 = v.body_kit.offset
	var missed: Array[String] = []
	var rear: Array[String] = []
	var set_n := 0
	for id: String in pk.order:
		var ix := int(pk.parts[id].idx)
		var on := ((int(mw[ix / 30]) >> (ix % 30)) & 1) == 1
		if on:
			set_n += 1
		var l: Dictionary = pk.parts[id].levels[0]
		var vs: PackedVector3Array = l.verts
		var cu: PackedByteArray = l.custom
		var moved := false
		for i in vs.size():
			if cu[i * 4 + 1] > 0 and d.field.offset(vs[i] + off, float(cu[i * 4 + 1]) / 255.0).length() > 0.0:
				moved = true
				break
		if moved and not on:
			missed.append(id)
		if on and BodyPack.part_aabb(pk.parts[id]).position.z + off.z > 0.5:
			rear.append(id)
	var mats: Array = v.body_kit.dent_materials()
	t.ok(missed.is_empty(), "every part the nose dent moves is in the part mask (%d set; missed %s)" % [set_n, missed])
	t.ok(rear.is_empty() and set_n > 0, "no part of the rear half is (%s)" % [rear])
	t.ok((mats[0] as ShaderMaterial).get_shader_parameter("dent_parts") == mask, "the body material takes the mask")
