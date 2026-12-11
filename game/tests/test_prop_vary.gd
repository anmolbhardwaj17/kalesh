## Per instance variation of a repeated Blender piece (P2-968, prop_baked.gdshader, prop_library.gd own_material_from,
## _vary, vary_seed, vary_custom; the kind's VARY): a kind with VARY turns the variation on per slot, a kind without it
## draws exactly as before, and the seed is fixed by a piece's place and differs between the bays of a block.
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
			t.ok((info["opts"] as Dictionary).has(id), "%s VARY names its own slot %s" % [kind, id])
			t.ok(bool(_own(kind, id).get_shader_parameter("vary_wear")), "%s %s: the wear state shifts per instance (the whole bay as one)" % [kind, id])
		t.ok(float(_own(kind, "kit_masonry").get_shader_parameter("vary_tint")) > 0.0, "%s: the plaster takes a repaint tint" % kind)
		var glass := _own(kind, "kit_glass")
		t.ok(bool(glass.get_shader_parameter("vary_curtain")), "%s: the curtains take a colour per instance" % kind)
		var ref: Vector3 = glass.get_shader_parameter("curtain_ref")
		t.ok(ref.dot(Vector3(0.2126, 0.7152, 0.0722)) > 0.24, "%s: the authored curtain is over the shader's light threshold (%.3f)" % [kind, ref.dot(Vector3(0.2126, 0.7152, 0.0722))])
		var r: Vector4 = glass.get_shader_parameter("open_rect")
		var share := float(glass.get_shader_parameter("open_share"))
		t.ok(r.x < r.y and r.z < r.w and r.x > -1.5 and r.y < 1.5 and r.z > 0.0 and r.w < 3.2, "%s: the open leaf lies on the bay's face (%s)" % [kind, r])
		t.ok(float(glass.get_shader_parameter("open_z")) < 0.0 and share > 0.0 and share < 0.5, "%s: behind the bars, a minority open (%.2f)" % [kind, share])


func test_a_kind_without_vary_draws_as_before() -> void:
	var m := _own("no_such_kind_p2_968", "kit_masonry")
	t.ok(m.get_shader_parameter("vary_wear") == null and m.get_shader_parameter("vary_tint") == null, "no VARY: no variation uniform set")
	t.ok(m.get_shader_parameter("vary_curtain") == null and m.get_shader_parameter("open_share") == null, "no curtain colour, no open leaf")


func test_the_seed_is_fixed_by_place_and_differs_per_bay() -> void:
	var seen := {}
	for r in 3:
		for c in 3:
			var at := Vector3(float(c - 1) * 3.0, float(r) * 3.2, 0.0)
			var s := PropLib.vary_seed(at)
			t.ok(s >= 0.0 and s < 1.0, "seed in 0..1 at %s" % at)
			t.ok(is_equal_approx(s, PropLib.vary_seed(at)), "the same place gives the same seed")
			seen[snappedf(s, 0.001)] = true
	t.ok(seen.size() == 9, "nine bays of a 3 by 3 block, nine seeds (%d)" % seen.size())
	var wc := PropLib.vary_custom(1, Vector3(4.0, 6.4, -2.0))
	t.ok(is_equal_approx(wc.r, 0.5) and is_equal_approx(wc.g, PropLib.vary_seed(Vector3(4.0, 6.4, -2.0))), "custom data: the wear state in red, the seed in green")
