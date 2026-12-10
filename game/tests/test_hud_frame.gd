## The grey HUD frame (P2-1067, GAMEPLAY_TRACK.md GP-4): the pure logic of game/ui/hud/hud_model.gd (a new goal top
## centre for 4 s then the tracker, money on change for 4 s with a count up, health that hides when full and calm for
## 8 s, the usable picker: dots within 6 m and the prompt within reach with at most 2 verbs, the readouts, why the HUD
## hides, the frame maths: coverage, margins, the centre box), the UI words (hud_words.gd CSV parse with quotes, the
## fallback to the key, every text key of the mission data has a word), the Saved note's words (R-047), and the view
## laid out at 1920x1080 by its own maths: a goal, a timer, money and the speed stay out of the centre box, inside the
## margins, under 9 percent of the frame, no text under 15 px.
extends RefCounted

const Check := preload("res://tests/check.gd")
const Model := preload("res://ui/hud/hud_model.gd")
const Words := preload("res://ui/hud/hud_words.gd")
const SaveNote := preload("res://ui/hud/save_note.gd")
const Hud := preload("res://ui/hud/hud.gd")
const PromptParts := preload("res://ui/hud/hud_prompt.gd")
const DT := 1.0 / 60.0

var t
var tree: SceneTree


static func _run(m: Model, seconds: float) -> void:
	for i in int(round(seconds / DT)):
		m.step(DT)


func test_objective_banner_then_tracker() -> void:
	var m := Model.new()
	t.ok(not m.banner_visible() and not m.tracker_visible(), "nothing before a goal")
	m.objective("Golden street run", "Drive south")
	t.ok(m.banner_visible() and not m.tracker_visible(), "a new goal shows top centre at once")
	_run(m, 3.9)
	t.ok(m.banner_visible(), "still top centre at 3.9 s")
	_run(m, 0.2)
	t.ok(not m.banner_visible() and m.tracker_visible(), "after 4 s it is in the tracker")
	m.objective("Golden street run", "Stop in the drop zone")
	t.ok(m.banner_visible() and m.goals == 2, "the next goal shows top centre again (%d goals)" % m.goals)
	m.clear_objective()
	t.ok(not m.banner_visible() and not m.tracker_visible(), "a pass or a quit clears both")


func test_money_on_change() -> void:
	var m := Model.new()
	m.money_seen(300)
	t.ok(not m.money_visible(), "the first reading is the baseline, not a change")
	m.money_seen(300)
	t.ok(not m.money_visible(), "the same balance shows nothing")
	m.money_seen(450)
	t.ok(m.money_visible() and m.money_value() == 300, "a change shows, counting up from the old balance")
	_run(m, 0.3)
	var mid := m.money_value()
	t.ok(mid > 300 and mid < 450, "half way through the count up it is between (%d)" % mid)
	_run(m, 0.4)
	t.ok(m.money_value() == 450, "the count up ends on the new balance in 0.6 s")
	_run(m, 3.2)
	t.ok(m.money_visible(), "still shown at 3.9 s")
	_run(m, 0.2)
	t.ok(not m.money_visible(), "it hides 4 s after the change")
	m.money_change(450, 200)
	t.ok(m.money_visible() and m.money_to == 200, "a spend shows too")
	m.money_seen(450)
	t.ok(m.money_to == 200, "a demo change is not undone by the next reading of the same balance")


func test_health_hides_when_full_and_calm() -> void:
	var m := Model.new()
	m.health_seen(1.0)
	t.ok(not m.health_visible(), "full and calm at the start: hidden")
	m.health_seen(0.7)
	t.ok(m.health_visible(), "a hit shows the vitals")
	_run(m, 20.0)
	m.health_seen(0.7)
	t.ok(m.health_visible(), "hurt: it stays while not full")
	m.health_seen(1.0)
	_run(m, 7.9)
	t.ok(m.health_visible(), "healed: still shown at 7.9 s")
	_run(m, 0.2)
	m.health_seen(1.0)
	t.ok(not m.health_visible(), "full and calm for 8 s: hidden")
	m.demo_health = 0.5
	m.demo_health_left = 2.0
	m.health_seen(1.0)
	t.ok(m.health_visible() and is_equal_approx(m.health, 0.5), "the demo health holds over the reading")


func test_usable_picker() -> void:
	var verbs := [{"action": "enter_exit", "verb": "verb_get_in"}, {"action": "a", "verb": "b"}, {"action": "c", "verb": "d"}]
	var items := [
		{"id": "far", "name": "Car", "dist": 6.5, "verbs": verbs},
		{"id": "mid", "name": "Auto", "dist": 4.0, "verbs": verbs},
		{"id": "near", "name": "Auto", "dist": 2.0, "reach": 2.6, "verbs": verbs},
		{"id": "edge", "name": "Box", "dist": 6.0, "verbs": verbs},
	]
	var r := Model.pick_usables(items)
	var ids: Array = (r.dots as Array).map(func(i: Dictionary) -> String: return str(i.id))
	t.ok(ids == ["near", "mid", "edge"], "dots on the usable things within 6 m, nearest first (%s)" % [ids])
	t.ok(str(r.prompt.get("id", "")) == "near", "the prompt is on the nearest in reach")
	t.ok((r.prompt.verbs as Array).size() == 2, "at most 2 verbs on a prompt")
	var out := Model.pick_usables([{"id": "x", "dist": 2.8, "reach": 2.6, "verbs": verbs}])
	t.ok(out.prompt.is_empty() and out.dots.size() == 1, "out of its reach: a dot, no prompt")
	var big := Model.pick_usables([{"id": "x", "dist": 3.5, "reach": 10.0, "verbs": verbs}])
	t.ok(big.prompt.is_empty(), "the prompt never shows past 3 m, whatever the reach")
	var none := Model.pick_usables([{"id": "x", "dist": 1.0, "verbs": []}])
	t.ok(none.prompt.is_empty(), "a thing with no verb gets no prompt")
	var a: Vector3 = PromptParts.roof_anchor(Vector3(10, 0.9, 20), Vector3(11.4, 0.1, 20.3), 0.85)
	t.ok(a.is_equal_approx(Vector3(10.7, 0.1 + 1.7 + PromptParts.PROMPT_UP_M, 20.15)),
		"a vehicle's prompt sits over the roof edge on its near door's side (%s)" % [a])


func test_readouts() -> void:
	t.ok(Model.fmt_timer(59.2) == "1:00" and Model.fmt_timer(59.0) == "0:59" and Model.fmt_timer(0.0) == "0:00"
		and Model.fmt_timer(125.5) == "2:06", "the timer is m:ss rounded up")
	t.ok(Model.fmt_money(950) == "950" and Model.fmt_money(12450) == "12,450" and Model.fmt_money(124500) == "1,24,500"
		and Model.fmt_money(12345678) == "1,23,45,678" and Model.fmt_money(-1200) == "-1,200", "rupees with Indian grouping")
	t.ok(Model.kmh(10.0) == 36 and Model.kmh(-5.0) == 18, "km/h from m/s, reversing counts too")


func test_hidden_reason() -> void:
	t.ok(Model.hidden_reason(false, false, false, true) == "", "shown in play")
	t.ok(Model.hidden_reason(true, true, true, true) == "pause", "the pause menu hides it first")
	t.ok(Model.hidden_reason(false, true, false, true) == "cover", "the map screen or a card hides it")
	t.ok(Model.hidden_reason(false, false, true, true) == "fly", "fly mode hides it")
	t.ok(Model.hidden_reason(false, false, false, false) == "no_player", "a scene with no player shows none")


func test_frame_maths() -> void:
	var s := Vector2(1920, 1080)
	var a := Rect2(64, 56, 400, 100)
	var b := Rect2(1920 - 64 - 200, 1080 - 56 - 80, 200, 80)
	var cov := Model.coverage([a, b, a], s)
	var want := (400.0 * 100.0 + 200.0 * 80.0) / (1920.0 * 1080.0)
	t.near(cov, want, 0.004, "coverage is the union of the rects (%.4f, want %.4f)" % [cov, want])
	var mg := Model.margins([a, b], s)
	t.ok(is_equal_approx(mg.left, 64.0) and is_equal_approx(mg.right, 64.0) and is_equal_approx(mg.top, 56.0)
		and is_equal_approx(mg.bottom, 56.0), "the margins are the smallest gaps to each edge (%s)" % [mg])
	var box := Model.centre_box(s)
	t.ok(box.position.is_equal_approx(Vector2(576, 270)) and box.size.is_equal_approx(Vector2(768, 540)), "the centre box is 40 by 50 percent")
	t.ok(Model.centre_clear([a, b], s) and not Model.centre_clear([Rect2(900, 500, 50, 50)], s), "a rect in the middle is caught")


func test_words() -> void:
	var w := Words.parse("keys,en\nhud_kmh,km/h\n\"quoted\",\"a, b \"\"c\"\"\"\r\n,empty key\nlast,no newline")
	t.ok(w.get("hud_kmh") == "km/h" and w.get("quoted") == "a, b \"c\"" and w.get("last") == "no newline" and w.size() == 3,
		"the CSV parse: quotes, commas in quotes, CRLF, an empty key skipped (%s)" % [w])
	t.ok(Words.load_file(Words.PATH), "game/data/translations/ui.csv loads")
	t.ok(Words.word("hud_kmh") == "km/h", "a key gives its word")
	t.ok(Words.word("no_such_key_x") == "no_such_key_x", "a missing key falls back to the key")
	# every text key of the mission data has a word (a goal never shows as its key)
	var missing: Array[String] = []
	var dir := DirAccess.open("res://data/missions")
	t.ok(dir != null, "the mission data folder opens")
	if dir == null:
		return
	var keys: Array[String] = []
	for f in dir.get_files():
		if not f.ends_with(".json"):
			continue
		var d: Variant = JSON.parse_string(FileAccess.get_file_as_string("res://data/missions/" + f))
		if not (d is Dictionary):
			continue
		keys.append(str(d.get("name", "")))
		for o: Dictionary in d.get("objectives", []):
			keys.append(str(o.get("goal", "")))
			for fl: Dictionary in o.get("fails", []):
				keys.append(str(fl.get("reason", "")))
		for fl: Dictionary in d.get("fails", []):
			keys.append(str(fl.get("reason", "")))
	for k in keys:
		if k != "" and Words.word(k) == k:
			missing.append(k)
	t.ok(keys.size() >= 10 and missing.is_empty(), "every mission name, goal and fail reason has a UI word (%d keys, missing %s)" % [keys.size(), missing])


func test_save_note_words() -> void:
	t.ok(SaveNote.words("autosave", "mission_crs0") == "mission done", "a mission pass says mission done, not the key (R-047)")
	t.ok(SaveNote.words("autosave", "vehicle_exit") == "on foot" and SaveNote.words("save", "x") == "game saved", "the other reasons keep their words")


## The view in the test tree at 1920x1080: a fake player on foot, then the demo feeds a goal, a timer and money.
func test_view_layout_1080() -> void:
	var root := tree.root
	var old_size := root.size
	root.size = Vector2i(1920, 1080)
	var player := Node3D.new()
	player.add_to_group("player")
	root.add_child(player)
	var hud: CanvasLayer = Hud.new()
	root.add_child(hud)
	await tree.process_frame
	hud.demo({"title": "mission_drv0", "goal": "goal_drv0_leave", "timer": 60.0, "money": 150})
	await tree.process_frame
	# P2-1099: every group comes in through the motion module; step it to rest
	for n in 20:
		hud.motion.step(DT)
	await tree.process_frame
	await tree.process_frame
	var i: Dictionary = hud.info()
	var e: Dictionary = i.elements
	t.ok(i.visible and i.hidden == "", "shown with a player (%s)" % i.hidden)
	t.ok(e.banner.visible and not e.tracker.visible and "Netaji Subhash Marg" in str(e.banner.text), "the goal is top centre in words (%s)" % e.banner.text)
	t.ok(e.timer.visible and e.timer.text == "1:00" and e.money.visible, "the timer and the money show (%s, %s)" % [e.timer.text, e.money.text])
	var f: Dictionary = i.frame
	t.ok(float(f.coverage) < 0.09 and float(f.coverageWithSlot) < 0.09, "under 9 percent of the frame (%.3f, %.3f with the minimap slot)" % [f.coverage, f.coverageWithSlot])
	t.ok(bool(f.centreClear), "nothing in the centre box (banner %s)" % [e.banner.rect])
	t.ok(float(f.margins.left) >= 57.5 and float(f.margins.right) >= 57.5 and float(f.margins.top) >= 54 and float(f.margins.bottom) >= 54,
		"margins of 3 percent of the width and 5 percent of the height (P2-1099: 57.6 and 54 px, %s)" % [f.margins])
	t.ok(f.minTextPx != null and float(f.minTextPx) >= 15.0, "no text under 15 px (%s)" % [f.minTextPx])
	t.ok(e.minimap.rect[2] > 200 and not e.health.visible and not e.speed.visible, "an empty minimap slot; health hidden when full; no speed on foot")
	hud.queue_free()
	player.queue_free()
	root.size = old_size
	await tree.process_frame


## P2-1125: the HUD overlap read (hud_model.gd overlaps): pairs by name, the area in px squared, touching edges, float
## slivers under a pixel and empty slots never count.
func test_overlaps_pairs() -> void:
	var none := Model.overlaps({"minimap": Rect2(58, 800, 300, 220), "speed": Rect2(1700, 960, 160, 64),
		"money": Rect2(1600, 120, 260, 40), "weapon": Rect2(1600, 80, 260, 40)})
	t.ok(none.is_empty(), "apart and edge to edge rects do not overlap (%s)" % [none])
	var sliver := Model.overlaps({"a": Rect2(0, 0, 100, 50), "b": Rect2(99.5, 0, 100, 50)})
	t.ok(sliver.is_empty(), "a half pixel sliver is not an overlap (%s)" % [sliver])
	var empty := Model.overlaps({"compass": Rect2(800, 40, 320, 0), "banner": Rect2(700, 30, 520, 80)})
	t.ok(empty.is_empty(), "an empty slot (no height) never overlaps (%s)" % [empty])
	var o := Model.overlaps({"subtitles": Rect2(660, 900, 600, 60), "prompts": Rect2(900, 940, 200, 50),
		"startCard": Rect2(700, 700, 520, 120), "minimap": Rect2(58, 800, 300, 220)})
	t.ok(o.size() == 1, "one pair overlaps (%s)" % [o])
	if o.size() == 1:
		t.ok(o[0].a == "prompts" and o[0].b == "subtitles", "the pair is named in order (%s)" % [o[0]])
		t.ok(is_equal_approx(float(o[0].px), 200.0 * 20.0), "its area is 4000 px squared (%s)" % [o[0].px])
	var three := Model.overlaps({"a": Rect2(0, 0, 100, 100), "b": Rect2(50, 50, 100, 100), "c": Rect2(90, 90, 20, 20)})
	t.ok(three.size() == 3, "every overlapping pair is listed once (%d)" % three.size())
