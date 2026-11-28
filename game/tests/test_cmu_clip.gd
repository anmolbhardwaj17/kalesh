## The CMU motion test clips (P2-727): the pure steps of game/characters/tools/cmu_clip.gd (a gait's best loop, the
## seated span, the turn to face +Z, the cut that puts a cycle's travel on Root) and the built library against
## game/data/people/motion_test.json.
extends RefCounted

const Clip := preload("res://characters/tools/cmu_clip.gd")
const TEST := "res://data/people/motion_test.json"
const P := "%GeneralSkeleton:"

var t


func test_best_cycle_finds_the_period_of_a_repeating_series() -> void:
	# a series that repeats every 11 samples (0.37 s at 30 a second), noise free
	var vals := PackedFloat32Array()
	for i in 60:
		vals.append(sin(TAU * float(i) / 11.0))
	var cost := func(i: int, j: int) -> float: return absf(vals[i] - vals[j]) + absf(cos(TAU * i / 11.0) - cos(TAU * j / 11.0))
	var b := Clip.best_cycle(vals.size(), 1.0 / 30.0, 0.3, 0.45, cost)
	t.ok(int(b[1]) - int(b[0]) == 11, "a period of 11 samples found (%d)" % (int(b[1]) - int(b[0])))
	t.ok(float(b[2]) < 1e-4, "its cost is about 0 (%f)" % float(b[2]))
	var none := Clip.best_cycle(vals.size(), 1.0 / 30.0, 0.3, 0.45, func(_i: int, _j: int) -> float: return INF)
	t.ok(int(none[0]) == -1, "nothing fits: -1")


func test_low_span_is_the_longest_low_run() -> void:
	var h := PackedFloat32Array([1.0, 0.5, 0.52, 1.0, 0.51, 0.5, 0.53, 0.5, 1.0])
	var s := Clip.low_span(h, 0.04)
	t.ok(s == [4, 7], "the longest run within 4 cm of the lowest is samples 4 to 7 (%s)" % str(s))
	t.ok(Clip.low_span(PackedFloat32Array(), 0.1) == [-1, -1], "no samples: [-1, -1]")


func test_turn_to_front_brings_a_direction_onto_plus_z() -> void:
	for d: Vector3 in [Vector3(1, 0, 0), Vector3(-1, 0, 0.2), Vector3(0, 0, -1), Vector3(0.3, 0, 1)]:
		var r := Basis(Vector3.UP, Clip.turn_to_front(d)) * d
		t.ok(absf(r.x) < 1e-5 and r.z > 0.0, "%s turned onto +Z (%s)" % [str(d), str(r)])


func test_cut_puts_a_cycles_travel_on_root_and_keeps_the_hips_in_place() -> void:
	var a := Animation.new()
	a.length = 2.0
	var hp := a.add_track(Animation.TYPE_POSITION_3D)
	a.track_set_path(hp, NodePath(P + "Hips"))
	var hr := a.add_track(Animation.TYPE_ROTATION_3D)
	a.track_set_path(hr, NodePath(P + "Hips"))
	for i in 21:
		var tm := i * 0.1
		# walking along -X at 1 a second with a 2 cm sway sideways
		a.position_track_insert_key(hp, tm, Vector3(3.0 - tm, 1.0, 5.0 + 0.02 * sin(TAU * tm)))
		a.rotation_track_insert_key(hr, tm, Quaternion(Vector3.UP, -PI / 2.0))
	var yaw := Clip.turn_to_front(Vector3(-1, 0, 0))
	var c := Clip.cut(a, 0.5, 1.5, yaw, true, true)
	var h := c.find_track(NodePath(P + "Hips"), Animation.TYPE_POSITION_3D)
	var r := c.find_track(NodePath(P + "Root"), Animation.TYPE_POSITION_3D)
	var worst := 0.0
	for k in c.track_get_key_count(h):
		var p: Vector3 = c.track_get_key_value(h, k)
		worst = maxf(worst, Vector2(p.x, p.z).length())
	t.ok(worst < 0.03, "the hips stay within 3 cm of the origin (%.3f m)" % worst)
	var end: Vector3 = c.track_get_key_value(r, c.track_get_key_count(r) - 1)
	t.ok(end.z > 0.99 and absf(end.x) < 1e-3, "Root travels 1 m toward +Z over the cycle (%s)" % str(end))
	t.ok(c.loop_mode == Animation.LOOP_LINEAR and is_equal_approx(c.length, 1.0), "a 1 s loop")


func test_the_built_library_has_every_pick() -> void:
	if not ResourceLoader.exists(Clip.LIB):
		t.ok(false, "rig/cmu/cmu.res is built (tools/characters/motion/cmu_build.mjs)")
		return
	var lib := load(Clip.LIB) as AnimationLibrary
	var test: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(TEST))
	for pk: Dictionary in test.picks:
		t.ok(lib.has_animation(StringName(pk.id)), "cmu.res has %s" % pk.id)
