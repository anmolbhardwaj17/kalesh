## Per instance variation of a repeated Blender piece (P2-968, prop_baked.gdshader, prop_library.gd own_material_from,
## _vary, vary_picks, vary_custom; the kind's VARY): a kind with VARY turns the variation on per slot, a kind without
## it draws exactly as before, the code is fixed by a piece's place, the tint is one per block, and no two neighbouring
## bays of a block read alike at 10 m (patch, grime, add-on, wear shift, paint, curtain, item).
extends RefCounted

const PropLib := preload("res://world/props/prop_library.gd")
const Kinds := preload("res://world/props/prop_kinds.gd")

var t
var tree: SceneTree

const VARIED := ["k4_window_bay", "k4_balcony_bay"]


func _src(name: String) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.resource_name = name
	var img := Image.create(4, 4, false, Image.FORMAT_RGBA8)
	img.fill(Color(0.6, 0.55, 0.45))
	m.albedo_texture = ImageTexture.create_from_image(img)
	return m


func _own(kind: String, id: String) -> ShaderMaterial:
	var albedo: Array[Texture2D] = []
	var rough: Array[Texture2D] = []
	return PropLib.own_material_from(kind, id, _src(id), albedo, rough)


func test_varied_kinds_turn_the_variation_on_per_slot() -> void:
	for kind: String in VARIED:
		var info := Kinds.info(kind)
		var vary: Dictionary = info.get("vary", {})
		t.ok(vary.size() > 0, "%s has VARY" % kind)
		for id: String in vary:
			if id == "all":
				continue
			t.ok((info["opts"] as Dictionary).has(id), "%s VARY names its own slot %s" % [kind, id])
			t.ok(bool(_own(kind, id).get_shader_parameter("vary_wear")), "%s %s: the wear state shifts per instance (the whole bay as one)" % [kind, id])
		var wall := _own(kind, "kit_masonry")
		t.ok(float(wall.get_shader_parameter("vary_tint")) > 0.0 and float(wall.get_shader_parameter("vary_grime")) > 0.0, "%s: the plaster takes a repaint tint and a grime level" % kind)
		t.ok(bool(wall.get_shader_parameter("vary_patch")), "%s: the plaster takes a repainted patch" % kind)
		if kind == "k4_balcony_bay":
			var dmax: Variant = _own(kind, "kit_paint").get_shader_parameter("addon_d_max")
			t.ok(dmax is Vector3 and (dmax as Vector3).z < 0.0, "%s: the item pick's boxes too" % kind)
		for id: String in info["opts"]:
			var amax: Vector3 = _own(kind, id).get_shader_parameter("addon_a_max")
			var bmax: Vector3 = _own(kind, id).get_shader_parameter("addon_b_max")
			t.ok(amax != null and bmax != null and amax.z < 0.0 and bmax.z < 0.0, "%s %s: both add-on boxes, in front of the shell" % [kind, id])
		var satin := _own(kind, "kit_satin")
		t.ok(bool(satin.get_shader_parameter("vary_paint")), "%s: the joinery takes a paint per instance" % kind)
		var glass := _own(kind, "kit_glass")
		t.ok(bool(glass.get_shader_parameter("vary_curtain")), "%s: the curtains take a colour per instance" % kind)
		var ref: Vector3 = glass.get_shader_parameter("curtain_ref")
		t.ok(ref.dot(Vector3(0.2126, 0.7152, 0.0722)) > 0.24, "%s: the authored curtain is over the shader's light threshold (%.3f)" % [kind, ref.dot(Vector3(0.2126, 0.7152, 0.0722))])
		var r: Vector4 = glass.get_shader_parameter("open_rect")
		t.ok(r.x < r.y and r.z < r.w and r.x > -1.5 and r.y < 1.5 and r.z > 0.0 and r.w < 3.2, "%s: the open leaf lies on the bay's face (%s)" % [kind, r])
		t.ok(float(glass.get_shader_parameter("open_z")) < 0.0, "%s: the open leaf is behind the bars" % kind)


func test_a_kind_without_vary_draws_as_before() -> void:
	var m := _own("no_such_kind_p2_968", "kit_masonry")
	t.ok(m.get_shader_parameter("vary_wear") == null and m.get_shader_parameter("vary_tint") == null, "no VARY: no variation uniform set")
	t.ok(m.get_shader_parameter("vary_curtain") == null and m.get_shader_parameter("open_z") == null and m.get_shader_parameter("addon_a_max") == null, "no curtain colour, no open leaf, no add-on")


## What tells a bay from its neighbour at 10 m (the tint is the block's: the same on both): patch, grime, curtain,
## add-on, wear shift, paint, item.
func _far(at: Vector3) -> Array:
	var p := PropLib.vary_picks(at, 7)
	return [p[1], p[2], p[3], p[5], p[6], p[7], p[8]]


func test_the_code_is_fixed_by_place_and_packs_the_picks() -> void:
	var at := Vector3(4.0, 6.4, -2.0)
	var p := PropLib.vary_picks(at)
	t.ok(p == PropLib.vary_picks(at), "the same place gives the same picks")
	t.ok(p.size() == PropLib.VARY_WEIGHTS.size(), "one pick per feature")
	for k in p.size():
		t.ok(p[k] >= 0 and p[k] < (PropLib.VARY_WEIGHTS[k] as Array).size(), "pick %d in range (%d)" % [k, p[k]])
	var c := PropLib.vary_custom(1, at)
	t.ok(is_equal_approx(c.r, 0.5), "red: the wear state")
	t.ok(is_equal_approx(c.g, float(p[0] + 5 * p[1] + 15 * p[2])) and is_equal_approx(c.b, float(p[3] + 7 * p[4] + 14 * p[5])) and is_equal_approx(c.a, float(p[6] + 3 * p[7] + 12 * p[8])), "green, blue, alpha: the packed picks %s" % [p])
	# a block is painted whole: every bay of one mass takes the block's tint
	var tints := {}
	for i in 12:
		tints[PropLib.vary_picks(Vector3(float(i) * 3.0, float(i % 3) * 3.2, 0.0), 4242)[0]] = true
	t.ok(tints.size() == 1, "one tint per block (%d)" % tints.size())
	var blocks := {}
	for b in 40:
		blocks[PropLib.vary_picks(at, b)[0]] = true
	t.ok(blocks.size() >= 4, "blocks differ in tint (%d of 5 seen over 40 blocks)" % blocks.size())


func test_no_two_neighbouring_bays_read_alike() -> void:
	# the look-dev stack (lookdev_stack.gd: bays at their LOD0 step, 3 m by 3.2 m and 3.25 m)
	for h: float in [3.2, 3.25]:
		for r in 3:
			for c in 3:
				var at := Vector3(float(c - 1) * 3.0, float(r) * h, 0.0)
				for d: Vector3 in [Vector3(3.0, 0.0, 0.0), Vector3(0.0, h, 0.0)]:
					var nb := at + d
					if nb.x > 3.01 or nb.y > 2.0 * h + 0.01:
						continue
					t.ok(_far(at) != _far(nb), "stack %.2f: bay %s and its neighbour %s differ at 10 m (%s, %s)" % [h, at, nb, _far(at), _far(nb)])
	# a long street front: the share of neighbouring bays alike at 31 m stays small
	var same := 0
	var n := 2000
	for i in n:
		var at := Vector3(float(i) * 3.0 + 1000.0, 3.0 * float(i % 4), -500.0 + float(i / 4))
		if _far(at) == _far(at + Vector3(3.0, 0.0, 0.0)):
			same += 1
	t.ok(float(same) / float(n) < 0.01, "neighbours alike at 10 m: %d of %d" % [same, n])


## (P2-850) The parked two-wheelers: the tank and panels take one of the kind's own paints (paint_1 to paint_3 set from
## VARY "paints", linear), every slot carries both helmet boxes, and a kerb row of bikes 0.9 m apart never repeats the
## same look on two neighbours (wear shift, paint, helmet) more than rarely; the joinery kinds keep the shader's
## default paints (no "paints": no paint_n set).
const TWO_WHEELERS := ["parked_moto", "parked_scooter"]


func _bike(at: Vector3) -> Array:
	var p := PropLib.vary_picks(at)
	return [p[5], p[6], p[7]]


func test_two_wheelers_paint_helmets_and_rows() -> void:
	for kind: String in TWO_WHEELERS:
		var c := Kinds.script_of(kind).get_script_constant_map()
		var paints: Array = c["PAINTS"]
		var tank := _own(kind, "metal_painted")
		t.ok(bool(tank.get_shader_parameter("vary_paint")), "%s: the tank and panels take a paint per instance" % kind)
		for i in 3:
			var want := Color(str(paints[i])).srgb_to_linear()
			var got: Variant = tank.get_shader_parameter("paint_%d" % (i + 1))
			t.ok(got is Vector3 and (got as Vector3).is_equal_approx(Vector3(want.r, want.g, want.b)), "%s paint_%d is %s (%s)" % [kind, i + 1, paints[i], got])
		var ref: Vector3 = tank.get_shader_parameter("paint_ref")
		var base := Color(str(c["PAINT"])).srgb_to_linear()
		t.ok(ref.is_equal_approx(Vector3(base.r, base.g, base.b)), "%s: the baked paint is the reference (%s)" % [kind, ref])
		for id: String in ["metal_painted", "metal_painted_dark", "metal_galvanised", "plastic_moulded", "print_sign"]:
			var m := _own(kind, id)
			t.ok(bool(m.get_shader_parameter("vary_wear")), "%s %s: the wear state shifts per instance" % [kind, id])
			var amax: Variant = m.get_shader_parameter("addon_a_max")
			var bmin: Variant = m.get_shader_parameter("addon_b_min")
			t.ok(amax is Vector3 and bmin is Vector3 and (amax as Vector3).x < 0.0 and (bmin as Vector3).x > 0.0, "%s %s: the left and the right helmet boxes" % [kind, id])
		var same := 0
		var n := 400
		for i in n:
			var at := Vector3(200.0 + float(i) * 0.9, 0.0, -80.0)
			if _bike(at) == _bike(at + Vector3(0.9, 0.0, 0.0)):
				same += 1
		t.ok(float(same) / float(n) < 0.08, "%s: neighbours alike in a kerb row: %d of %d" % [kind, same, n])
	var satin := _own("k4_window_bay", "kit_satin")
	t.ok(satin.get_shader_parameter("paint_1") == null, "the joinery keeps the shader's default paints")
