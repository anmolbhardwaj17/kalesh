## The cine core's shot schema (P2-487, game/cine/shot.gd): the validator names each bad field, the loader reads the old
## storyboard shots into the same spec as a new shot file, and the hand-back weight of cine_camera.gd.
extends RefCounted

const Shot := preload("res://cine/shot.gd")
const CineCamera := preload("res://cine/cine_camera.gd")

var t
var tree: SceneTree


func _good() -> Dictionary:
	return {"id": "g", "length_s": 4.0, "keys": [{"t": 0, "pos": [0, 2, 0], "look": [0, 1, -10], "fov": 60},
		{"t": 4, "pos": [5, 3, 0], "look": [0, 1, -10]}], "ease": "inout", "anchor": {"kind": "world"},
		"subject": {"kind": "place", "id": "x"}, "lens": {"dof": {"aperture": 2.8}}, "hand_back": {"blend_s": 1.0}}


func _bad(change: Callable) -> Array[String]:
	var s := _good()
	change.call(s)
	return Shot.validate(s)


func test_a_good_shot_has_no_errors_and_bad_ones_name_their_field() -> void:
	t.ok(Shot.validate(_good()).is_empty(), "the good shot passes (%s)" % ", ".join(Shot.validate(_good())))
	var cases := [
		["keys:", func(s: Dictionary) -> void: s.keys = []],
		["keys[1].pos:", func(s: Dictionary) -> void: s.keys[1].pos = [1, 2]],
		["keys[1].t:", func(s: Dictionary) -> void: s.keys[1].t = 0],
		["keys[0].t:", func(s: Dictionary) -> void: s.keys[0].t = "soon"],
		["keys[0].fov:", func(s: Dictionary) -> void: s.keys[0].fov = 200],
		["keys[0].look:", func(s: Dictionary) -> void: s.keys[0].look = [0, 2, 0]],
		["keys[1].hour:", func(s: Dictionary) -> void: s.keys[1].hour = 30],
		["length_s:", func(s: Dictionary) -> void: s.length_s = -1],
		["ease:", func(s: Dictionary) -> void: s.ease = "bouncy"],
		["speed[0]:", func(s: Dictionary) -> void: s.speed = [[0, -1]]],
		["anchor.kind:", func(s: Dictionary) -> void: s.anchor = {"kind": "moon"}],
		["anchor.id:", func(s: Dictionary) -> void: s.anchor = {"kind": "agent"}],
		["subject.kind:", func(s: Dictionary) -> void: s.subject = {"id": "x"}],
		["lens.dof.aperture:", func(s: Dictionary) -> void: s.lens.dof.aperture = 40],
		["shake.amp_deg:", func(s: Dictionary) -> void: s.shake = {"amp_deg": -2}],
		["hand_back.blend_s:", func(s: Dictionary) -> void: s.hand_back = {"blend_s": -1}],
	]
	for c: Array in cases:
		var e := _bad(c[1])
		t.ok(e.size() == 1 and e[0].begins_with(c[0]), "refused with the field named %s (%s)" % [c[0], ", ".join(e)])
	var not_obj := Shot.validate([1, 2])
	t.ok(not_obj.size() == 1 and not_obj[0] == "shot: must be an object", "a shot that is not an object")


func test_an_old_storyboard_shot_and_a_shot_file_give_the_same_spec() -> void:
	var old := {"id": "o", "duration_s": 3.0, "keys": [{"t": 0, "pos": [0, 2, 0], "look": [0, 0, -9]}, {"t": 1, "pos": [4, 2, 0]}],
		"dolly_zoom": true, "dof": {"focus_m": 6, "aperture": 4}, "near": 0.1, "cut_in": "ramp"}
	var new := {"id": "o", "length_s": 3.0, "keys": old.keys, "lens": {"dolly_zoom": true, "dof": {"focus_m": 6, "aperture": 4}, "near": 0.1},
		"speed": Shot.RAMP_IN}
	var a := Shot.spec(old)
	var b := Shot.spec(new)
	for f: String in ["id", "length_s", "ease", "speed", "lens"]:
		t.ok(str(a[f]) == str(b[f]), "%s matches (%s / %s)" % [f, a[f], b[f]])
	t.ok(a.ease == "inout", "two keys ease in and out by default")
	t.ok(float(a.lens.far) < 0.0, "no far plane: the game camera's")
	t.ok((a.keys[1].look as Vector3).is_equal_approx(Vector3(0, 0, -9)), "keys are normalised (look carried)")
	t.ok(Shot.spec({"motion": "dolly_zoom", "keys": old.keys}).lens.dolly_zoom, "motion dolly_zoom is a dolly zoom")
	t.ok(Shot.spec({"keys": [old.keys[0]]}).ease == "linear", "one key: linear")


func test_the_shot_file_of_the_cine_play_scenario_loads() -> void:
	var f := Shot.load_file("res://data/cine/pd01_stand_pan.json")
	t.ok(f.errors.is_empty(), "pd01_stand_pan.json is a good shot (%s)" % ", ".join(f.errors))
	t.near(float(f.spec.length_s), 4.0, 1e-9, "4 s long")
	var miss := Shot.load_file("res://data/cine/none.json")
	t.ok(miss.errors.size() == 1 and str(miss.errors[0]).begins_with("file:"), "a missing file is a file error")


func test_hand_back_weight() -> void:
	t.near(CineCamera.handback_weight(0.0, 4.0, 1.0), 0.0, 1e-9, "none before the blend")
	t.near(CineCamera.handback_weight(3.0, 4.0, 1.0), 0.0, 1e-9, "none at its start")
	t.near(CineCamera.handback_weight(3.5, 4.0, 1.0), 0.5, 1e-9, "half way")
	t.near(CineCamera.handback_weight(4.0, 4.0, 1.0), 1.0, 1e-9, "all the game camera at the end")
	t.near(CineCamera.handback_weight(3.9, 4.0, 0.0), 0.0, 1e-9, "no blend: a cut at the end")
	t.near(CineCamera.handback_weight(4.0, 4.0, 0.0), 1.0, 1e-9, "no blend: the game camera at the end")
