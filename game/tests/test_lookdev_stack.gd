## A storey bay stacked into a facade on the look-dev stage (P2-1060, game/scenes/lookdev/lookdev_stack.gd): which ids
## name a stack, and that a missing bake is a warning and no model, never an error.
extends RefCounted

const Stack := preload("res://scenes/lookdev/lookdev_stack.gd")
const Baked := preload("res://scenes/lookdev/lookdev_baked.gd")

var t
var tree: SceneTree


func test_stack_ids_name_their_kind_and_wear_state() -> void:
	t.ok(Stack.parse("k3_window_band__stack_used") == {"kind": "k3_window_band", "state": "used"}, "a wear state")
	t.ok(Stack.parse("k3_window_band__stack_shiny").is_empty(), "an unknown state is no stack")
	t.ok(Stack.parse("k3_window_band__stack_").is_empty(), "no state is no stack")
	t.ok(Stack.parse("__stack_used").is_empty(), "no kind is no stack")
	t.ok(Stack.parse("k3_window_band__bake_used").is_empty(), "a bake id is no stack")
	t.ok(Baked.parse("k3_window_band__stack_used").is_empty(), "a stack id is no bake id")


func test_a_missing_bake_is_no_stack() -> void:
	t.ok(Stack.build("no_such_kind_p2_1060", "used") == null, "null, with a warning")
