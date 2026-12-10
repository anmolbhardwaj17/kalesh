## The control hint stack (P2-1100; HUD_GTA6_REFERENCE.md section 3, layer B): the pure logic of
## game/ui/hud/hints_model.gd (the first 3 entries of a mode teach for 6 s, then only 10 s idle or the help key; a
## card, a cutscene or a subtitle line blocks; Off, Dynamic, On; the vehicle prompt rules the vehicle; the map screen
## is an overlay that never counts a play entry; at most 3 lines in play and 4 on the map; prompt visibility is
## opacity), the data (game/data/hud_hints.json against the InputMap and ui.csv; hud.json's settings), the save's get
## and set pair (save.gd hint_seen, set_hint_seen) through a save and a load, and the stack laid out in a vehicle above
## the speed with no overlap.
extends RefCounted

const Check := preload("res://tests/check.gd")
const Model := preload("res://ui/hud/hints_model.gd")
const Words := preload("res://ui/hud/hud_words.gd")
const Save := preload("res://core/save.gd")
const Hud := preload("res://ui/hud/hud.gd")
const DT := 1.0 / 60.0

var t
var tree: SceneTree


static func _model() -> Model:
	var m := Model.new()
	m.load_lines({"modes": {
		"foot": [{"action": "sprint", "key": "hint_foot_sprint"}, {"action": "jump", "key": "hint_foot_jump"}],
		"vehicle": [{"action": "handbrake", "key": "hint_vehicle_handbrake"}, {"action": "look_back", "key": "hint_vehicle_look_back"},
			{"action": "enter_exit", "key": "hint_vehicle_enter_exit"}],
		"map": [{"mouse": "left", "key": "hint_map_place_marker"}, {"mouse": "drag", "key": "hint_map_pan"},
			{"mouse": "wheel", "key": "hint_map_zoom"}, {"action": "map_screen", "key": "hint_map_back"}]}})
	return m


## Runs the model for `s` seconds in one play mode; `active` every step or none. Answers the largest line count seen.
static func _run(m: Model, s: float, play: String, active := false, map := false, block := "") -> int:
	var most := 0
	for i in int(round(s / DT)):
		m.step(DT, play, map, active, false, block)
		most = maxi(most, m.shown_lines().size())
	return most


func test_teach_three_times_then_idle_or_help() -> void:
	var m := _model()
	m.step(DT, "vehicle", false, false, false, "")
	t.ok(m.reason == "teach" and int(m.seen.vehicle) == 0, "the mode the game starts in teaches and is no entry (%s)" % m.info())
	for n in 3:
		_run(m, 1.0, "foot", true)
		m.step(DT, "vehicle", false, true, false, "")
		t.ok(m.reason == "teach" and m.shown_lines().size() == 3, "entry %d of the vehicle teaches 3 lines (%s)" % [n + 1, m.info()])
		_run(m, 5.8, "vehicle", true)
		t.ok(m.showing(), "entry %d still shows at 5.8 s" % [n + 1])
		_run(m, 0.3, "vehicle", true)
		t.ok(not m.showing(), "entry %d is gone after 6 s (%s)" % [n + 1, m.reason])
	_run(m, 1.0, "foot", true)
	m.step(DT, "vehicle", false, true, false, "")
	t.ok(not m.showing() and int(m.seen.vehicle) == 4, "the 4th entry shows nothing (seen %d)" % int(m.seen.vehicle))
	t.ok(_run(m, 9.8, "vehicle") == 0, "nothing for 9.8 s idle")
	_run(m, 0.3, "vehicle")
	t.ok(m.reason == "idle" and m.shown_lines().size() == 3, "10 s idle shows the hints (%s)" % m.reason)
	m.step(DT, "vehicle", false, true, false, "")
	t.ok(not m.showing(), "an input hides them")
	m.step(DT, "vehicle", false, true, true, "")
	t.ok(m.reason == "help", "the help key shows them")
	_run(m, 5.9, "vehicle", true)
	t.ok(m.reason == "help", "the help key holds them 6 s")
	_run(m, 0.2, "vehicle", true)
	t.ok(not m.showing(), "and they go after 6 s")
	m.step(DT, "vehicle", false, true, true, "")
	m.step(DT, "vehicle", false, true, true, "")
	t.ok(not m.showing(), "the help key again hides them")


func test_calm_walk_and_settings() -> void:
	var m := _model()
	m.step(DT, "foot", false, true, false, "")
	_run(m, 6.5, "foot", true)
	t.ok(_run(m, 20.0, "foot", true) == 0, "Dynamic: a calm 20 s walk after the teaching shows 0 lines")
	m.set_bottom_right("on")
	t.ok(_run(m, 20.0, "foot", true) == 2 and m.reason == "on", "On: the foot lines always (2 here, never above 3)")
	t.ok(_run(m, 2.0, "foot", true, false, "subtitle") == 0 and m.blocked == "subtitle", "On: none while a subtitle line is up")
	t.ok(_run(m, 2.0, "foot", true, false, "card") == 0, "On: none while a card is up")
	t.ok(_run(m, 2.0, "foot", true, false, "cutscene") == 0, "On: none in a cutscene")
	m.set_bottom_right("off")
	t.ok(_run(m, 1.0, "vehicle", true) == 0 and _run(m, 12.0, "vehicle") == 0, "Off: none, even the teaching of a new mode and idle")
	m.set_bottom_right("dynamic")
	m.set_vehicle("on")
	t.ok(_run(m, 1.0, "vehicle", true) == 3, "the vehicle prompt On rules the vehicle")
	m.set_vehicle("off")
	t.ok(_run(m, 12.0, "vehicle") == 0, "the vehicle prompt Off: nothing in a vehicle, even idle")
	m.set_bottom_right("off")
	m.set_vehicle("on")
	t.ok(_run(m, 1.0, "vehicle") == 0, "bottom right Off wins over the vehicle prompt")
	t.ok(m.set_visibility(3) and is_equal_approx(m.opacity(), 0.3), "prompt visibility 3 is 30 percent opacity")
	t.ok(not m.set_visibility(0) and not m.set_visibility(11) and m.visibility == 3, "visibility stays 1 to 10")
	t.ok(not m.set_bottom_right("always") and not m.set_in_world("dynamic") and m.set_in_world("off") and not m.in_world, "the setting names")


func test_map_overlay() -> void:
	var m := _model()
	m.step(DT, "vehicle", false, true, false, "")
	_run(m, 7.0, "vehicle", true)
	m.step(DT, "vehicle", true, true, false, "")
	t.ok(m.mode() == "map" and m.reason == "teach" and m.shown_lines().size() == 4, "the map screen teaches 4 lines (%s)" % m.info())
	_run(m, 2.0, "vehicle", true, true)
	m.step(DT, "vehicle", false, true, false, "")
	t.ok(m.mode() == "vehicle" and int(m.seen.vehicle) == 0 and not m.showing(), "the start is no entry and closing the map is no vehicle entry (%s)" % m.info())


func test_data() -> void:
	var words := Words.parse(FileAccess.get_file_as_string(Words.PATH))
	var j := JSON.new()
	t.ok(j.parse(FileAccess.get_file_as_string("res://data/hud_hints.json")) == OK and j.data is Dictionary, "hud_hints.json parses")
	var errs := Model.validate_lines(j.data, InputMap.get_actions(), words)
	t.ok(errs.is_empty(), "hud_hints.json is valid against the InputMap and ui.csv (%s)" % [errs])
	var m := Model.new()
	m.load_lines(j.data)
	t.ok((m.lines.foot as Array).size() <= 3 and (m.lines.vehicle as Array).size() <= 3 and (m.lines.map as Array).size() <= 4,
		"at most 3 lines in play and 4 on the map")
	var bad := Model.validate_lines({"modes": {"foot": [{"action": "no_such", "key": "hint_foot_sprint"}, {"key": "hint_foot_jump"},
		{"mouse": "right", "key": "hint_vehicle_z"}, {"action": "jump", "key": "hint_foot_jump"}], "vehicle": [], "map": [{"mouse": "left", "key": "hint_map_missing"}]}},
		InputMap.get_actions(), words)
	t.ok(bad.size() == 7, "a missing action, no glyph, a bad mouse with a wrong key, 4 lines, no vehicle lines, a missing word (%s)" % [bad])
	t.ok(InputMap.has_action("hud_help"), "the help key hud_help is an input action")
	var f1 := 0
	for a: StringName in InputMap.get_actions():
		for e in InputMap.action_get_events(a):
			if e is InputEventKey and ((e as InputEventKey).physical_keycode == KEY_F1 or (e as InputEventKey).keycode == KEY_F1):
				f1 += 1
	t.ok(f1 == 1, "F1 is the help key's alone (%d actions)" % f1)
	t.ok(j.parse(FileAccess.get_file_as_string("res://data/hud.json")) == OK, "hud.json parses")
	t.ok(Model.validate_config(j.data).is_empty(), "hud.json's prompt and hint settings are valid (%s)" % [Model.validate_config(j.data)])
	t.ok(Model.validate_config({"prompts": {"inWorld": "maybe", "visibility": 12, "vehicle": "x"}, "hints": {"idleS": 0}}).size() == 4,
		"bad settings are caught")
	m.load_config(j.data)
	t.ok(m.teach_times == 3 and is_equal_approx(m.teach_s, 6.0) and is_equal_approx(m.idle_s, 10.0) and m.visibility == 10,
		"hud.json: 3 times, 6 s, 10 s idle, visibility 10")


func test_save_pair() -> void:
	var dir := Check.tmp_dir("save_hints")
	var s := Save.new(dir, "slot")
	s.new_game()
	t.ok(s.hint_seen("vehicle") == 0, "a new game has seen no mode")
	s.set_hint_seen("vehicle", 2)
	s.set_hint_seen("map", 1)
	t.ok(s.save(), "saved")
	var s2 := Save.new(dir, "slot")
	t.ok(s2.load() and s2.hint_seen("vehicle") == 2 and s2.hint_seen("map") == 1 and s2.hint_seen("foot") == 0,
		"the counts come back from the file (%s)" % [s2.data.shared.get("hints")])


## The view at 1920x1080 with a fake driven vehicle: the stack above the speed, no overlap, one region round both.
func test_view_vehicle_stack() -> void:
	var root := tree.root
	var old_size := root.size
	root.size = Vector2i(1920, 1080)
	var sc := GDScript.new()
	sc.source_code = "extends Node3D\nvar speed := 0.0\nfunc foot_position() -> Vector3:\n\treturn global_position\n"
	sc.reload()
	var player := Node3D.new()
	player.set_script(sc)
	player.add_to_group("player")
	root.add_child(player)
	var hud: CanvasLayer = Hud.new()
	root.add_child(hud)
	await tree.process_frame
	hud.hints.model.set_bottom_right("on")
	for i in 30:
		hud.model.step(DT)
		hud.motion.step(DT)
		hud.hints.tick(DT)
		await tree.process_frame
	var hi: Dictionary = hud.hints.info()
	var sr: Rect2 = hud._speed.get_global_rect()
	var hr: Rect2 = hud.hints.stack.get_global_rect()
	t.ok(str(hud.mode) == "vehicle" and int(hi.value.lines) == 3 and bool(hi.visible), "3 vehicle lines show (%s, %s)" % [hud.mode, hi])
	t.ok(not hr.intersects(sr) and hr.end.y <= sr.position.y, "the stack sits above the speed, 0 px overlap (%s, %s)" % [hr, sr])
	var br: Rect2 = hud.hints.back_rect
	# P2-1124: no backing is drawn (GTA VI shows none); back_rect is the region of both
	t.ok(hud.hints.panels() == 0 and br.grow(0.5).encloses(sr) and br.position.y <= hr.position.y + 0.5, "one region holds both, no panel drawn (%s, speed %s)" % [br, sr])
	var g: Dictionary = hud.groups_info()
	t.ok(str(g.hints.at) == "bottom_right" and bool(g.hints.visible), "the hint group is bottom right (%s)" % [g.hints])
	hud.hints.model.set_visibility(3)
	await tree.process_frame
	t.ok(is_equal_approx(hud.hints.stack.modulate.a, 0.3), "visibility 3: the stack at 30 percent (%s)" % hud.hints.stack.modulate.a)
	hud.queue_free()
	player.queue_free()
	await tree.process_frame
	root.size = old_size
