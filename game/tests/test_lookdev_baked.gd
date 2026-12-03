## A Blender bake on the look-dev stage (P2-830, game/scenes/lookdev/lookdev_baked.gd): which asset ids name a bake,
## where its folder is, and that a missing bake is a warning and no model, never an error.
extends RefCounted

const Baked := preload("res://scenes/lookdev/lookdev_baked.gd")

var t
var tree: SceneTree


func test_bake_ids_name_their_kind_and_wear_state() -> void:
	t.ok(Baked.parse("handcart__bake") == {"kind": "handcart", "state": ""}, "the glb's own maps")
	t.ok(Baked.parse("barricade_water_red__bake_used") == {"kind": "barricade_water_red", "state": "used"}, "a wear state")
	t.ok(Baked.parse("handcart").is_empty(), "a library kind is no bake")
	t.ok(Baked.parse("handcart__bake_shiny").is_empty(), "an unknown state is no bake")
	t.ok(Baked.parse("__bake").is_empty(), "no kind is no bake")


func test_the_bake_folder_is_the_reports_folder_of_the_kind() -> void:
	var d := Baked.dir_of("handcart")
	t.ok(d.ends_with("harness/reports/blender_bake/handcart"), "harness/reports/blender_bake/<kind> (%s)" % d)
	t.ok(not d.contains(".."), "a plain path (%s)" % d)


func test_a_missing_bake_is_no_model() -> void:
	t.ok(Baked.load_node("no_such_kind_p2_830", "used") == null, "null, with a warning")
