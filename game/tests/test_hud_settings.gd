## The HUD settings (P2-1148): hud_settings.gd (defaults from game/data/hud.json, stored values over them with bad ones
## named, the page's rows and steps), the settings file of the save core (save.gd set_settings, load_settings: a round
## trip, a damaged file kept as .bak with the defaults holding), a Hud view that takes the choices at once (minimap Off
## hides it in a vehicle, compass On, reduced motion gives 0 px slide through a whole enter, the hint stack, the
## captions and the wanted corner), the subtitle size steps, the HUD page's keys and every HUD file under 600 lines.
extends RefCounted

const Check := preload("res://tests/check.gd")
const Save := preload("res://core/save.gd")
const Hud := preload("res://ui/hud/hud.gd")
const Settings := preload("res://ui/hud/hud_settings.gd")
const Page := preload("res://ui/hud/settings_page.gd")
const Motion := preload("res://ui/hud/hud_motion.gd")
const DT := 1.0 / 60.0
const LIMIT := 600

var t
var tree: SceneTree


func _cfg() -> Dictionary:
	var j := JSON.new()
	j.parse(FileAccess.get_file_as_string("res://data/hud.json"))
	return j.data


func test_defaults_from_hud_json() -> void:
	var s := Settings.new()
	s.load_defaults(_cfg())
	var d := s.to_dict()
	for id: String in d.groups:
		t.ok(str(d.groups[id]) == "dynamic", "row %s starts Dynamic as hud.json has it (%s)" % [id, d.groups[id]])
	t.ok((d.groups as Dictionary).size() == 9, "nine group rows: minimap, compass, vitals, money, speed, hints, prompts, captions, wanted (%s)" % [d.groups.keys()])
	t.ok(s.nav == "both" and s.subtitle_size == "normal" and not s.reduced and s.source == "defaults", "both, normal, no reduced motion (%s)" % [d])
	t.ok(s.rows().size() == 12, "the page has 12 rows (%d)" % s.rows().size())


func test_stored_values_and_errors() -> void:
	var s := Settings.new()
	var errs := s.from_dict({"groups": {"minimap": "off", "compass": "on", "radar": "on", "money": "loud"},
		"navigation": "line", "subtitleSize": "huge", "reducedMotion": true})
	t.ok(s.groups.minimap == "off" and s.groups.compass == "on" and s.groups.money == "dynamic", "good values taken, a bad one keeps the default (%s)" % [s.groups])
	t.ok(errs.size() == 3, "the unknown row, the bad mode and the bad size are named (%s)" % [errs])
	t.ok(s.nav == "line" and s.subtitle_size == "normal" and s.reduced, "navigation and reduced taken, the bad size kept (%s)" % [s.to_dict()])
	var back := Settings.new()
	back.from_dict(JSON.parse_string(JSON.stringify(s.to_dict())))
	t.ok(back.to_dict() == s.to_dict(), "a JSON round trip keeps every choice")


func test_rows_step_and_clamp() -> void:
	var s := Settings.new()
	t.ok(s.step_row(0, 1) and s.groups.minimap == "on", "Right steps Dynamic to On")
	t.ok(not s.step_row(0, 1) and s.groups.minimap == "on", "On is the end: no wrap")
	t.ok(s.step_row(0, -1) and s.step_row(0, -1) and s.groups.minimap == "off", "Left twice reaches Off")
	t.ok(s.step_row(9, 1) and s.nav == "line" and s.step_row(9, 1) and s.nav == "chevrons", "navigation steps both, line, chevrons")
	t.ok(s.step_row(10, 1) and s.subtitle_k() == 1.3 and s.step_row(10, 1) and s.subtitle_k() == 1.6, "subtitle size 1.0, 1.3, 1.6")
	t.ok(s.step_row(11, 1) and s.reduced, "reduced motion on")
	t.ok(not s.set_row("minimap", "loud") and not s.set_row("nope", "on"), "a bad value or row changes nothing")
	t.ok(s.changes == 8, "eight changes counted (%d)" % s.changes)
	t.ok(Settings.nav_parts("both") == {"line": true, "chevrons": true} and Settings.nav_parts("line") == {"line": true, "chevrons": false}
		and Settings.nav_parts("chevrons") == {"line": false, "chevrons": true}, "the three navigation presets")


func test_settings_file_round_trip() -> void:
	var dir := Check.tmp_dir("hud_settings")
	var a := Save.new(dir, "slot")
	t.ok(not a.load_settings() and a.settings.is_empty(), "no file: no settings, no warning")
	t.ok(a.set_settings("hud", {"groups": {"minimap": "off"}, "navigation": "line"}), "the write works")
	t.ok(FileAccess.file_exists(dir + "slot.settings.json") and not FileAccess.file_exists(dir + "slot.settings.json.tmp"), "the file is there, no temp file left")
	t.ok(not FileAccess.file_exists(dir + "slot.json") and int(a.data.seq) == 0, "a settings write is not a save of the game")
	var b := Save.new(dir, "slot")
	t.ok(b.load_settings() and str(b.settings.hud.groups.minimap) == "off" and str(b.settings.hud.navigation) == "line", "a new core reads it back (%s)" % [b.settings])
	t.ok(not b.settings.has("version") and (b.to_progress().settings as Dictionary).has("hud"), "progress shows the settings without the version")
	var f := FileAccess.open(dir + "slot.settings.json", FileAccess.WRITE)
	f.store_string("{\"hud\": ")
	f.close()
	var c := Save.new(dir, "slot")
	t.ok(not c.load_settings() and c.settings.is_empty() and FileAccess.file_exists(dir + "slot.settings.json.bak"), "a damaged file is kept as .bak, the defaults hold")
	t.ok(c.warnings.size() == 1, "with one warning (%s)" % [c.warnings])
	Check.remove_tree(dir)


## A Hud in a vehicle at 1920x1080: the choices take effect at once and are written to the store.
func test_view_applies_choices() -> void:
	var root := tree.root
	var old_size := root.size
	root.size = Vector2i(1920, 1080)
	var sc := GDScript.new()
	sc.source_code = "extends Node3D\nvar speed := 6.0\nfunc foot_position() -> Vector3:\n\treturn global_position\n"
	sc.reload()
	var player := Node3D.new()
	player.set_script(sc)
	player.add_to_group("player")
	root.add_child(player)
	var dir := Check.tmp_dir("hud_settings_view")
	var store := Save.new(dir, "slot")
	store.set_settings("hud", {"groups": {"compass": "on"}})
	var hud: CanvasLayer = Hud.new()
	hud.settings_store = store
	root.add_child(hud)
	await tree.process_frame
	await tree.process_frame
	t.ok(hud.settings_loaded and hud.settings.source == "saved" and str(hud.compass.model.visibility) == "on", "the stored compass On applied on the first frame (%s)" % [hud.settings.info()])
	t.ok(hud.mode == "vehicle", "the view is in a vehicle (%s)" % hud.mode)
	for i in 30:
		hud.motion.step(DT)
		await tree.process_frame
	t.ok(hud.motion.alpha("minimap") > 0.99, "Dynamic: the minimap shows in a vehicle (%.2f)" % hud.motion.alpha("minimap"))
	t.ok(hud.set_setting("minimap", "off") and bool(hud.settings_write.ok), "minimap Off is written (%s)" % [hud.settings_write])
	for i in 30:
		hud.motion.step(DT)
		await tree.process_frame
	t.ok(hud.motion.alpha("minimap") == 0.0 and not hud.minimap.is_visible_in_tree(), "Off hides it in a vehicle (%.2f)" % hud.motion.alpha("minimap"))
	var back := Save.new(dir, "slot")
	back.load_settings()
	t.ok(str(back.settings.hud.groups.minimap) == "off" and str(back.settings.hud.groups.compass) == "on", "the file holds both choices (%s)" % [back.settings])
	# the other rows reach their parts
	hud.set_setting("hints", "off")
	hud.set_setting("captions", "off")
	hud.set_setting("wanted", "on")
	hud.set_setting("navigation", "chevrons")
	var ap: Dictionary = Settings.applied(hud)
	t.ok(ap.modes.hints == "off" and ap.modes.captions == "off" and ap.modes.wanted == "on" and not bool(ap.routeLine),
		"hints, captions, the wanted corner and the route line follow (%s)" % [ap])
	t.ok(hud.motion.group("weapon").mode == "on" and hud.motion.group("subtitles").mode == "off", "the corner row sets both groups")
	# reduced motion: an enter has no slide frame
	hud.set_setting("reducedMotion", "on")
	t.ok(hud.motion.reduced and hud.hints.motion.reduced, "reduced motion on both motion modules")
	hud.set_setting("minimap", "on")
	var max_off := 0.0
	var alphas: Array[float] = []
	for i in 60:
		hud.motion.step(DT)
		await tree.process_frame
		max_off = maxf(max_off, hud.motion.offset("minimap").length())
		alphas.append(hud.motion.alpha("minimap"))
	t.ok(max_off == 0.0 and alphas.back() > 0.99, "the minimap comes back in 1 s with 0 px slide (max %.2f, alpha %.2f)" % [max_off, alphas.back()])
	hud.queue_free()
	player.queue_free()
	await tree.process_frame
	root.size = old_size
	Check.remove_tree(dir)


## Reduced motion in the motion module alone: a full enter and exit of every group has 0 px offset.
func test_reduced_has_no_slide() -> void:
	var m := Motion.new()
	m.reduced = true
	for n: String in Motion.GROUPS:
		m.want(n, true, true)
	var worst := 0.0
	for i in 30:
		m.step(DT)
		for n: String in Motion.GROUPS:
			worst = maxf(worst, m.offset(n).length())
	for n: String in Motion.GROUPS:
		m.want(n, false, true)
	for i in 30:
		m.step(DT)
		for n: String in Motion.GROUPS:
			worst = maxf(worst, m.offset(n).length())
	t.ok(worst == 0.0, "no group slides with reduced motion (%.2f px)" % worst)


## The page with real keys: Down to a row, Right changes it through the Hud.
func test_page_keys() -> void:
	var dir := Check.tmp_dir("hud_settings_page")
	var hud: CanvasLayer = Hud.new()
	hud.settings_store = Save.new(dir, "slot")
	tree.root.add_child(hud)
	var page: VBoxContainer = Page.new()
	page.hud = hud
	tree.root.add_child(page)
	await tree.process_frame
	page.visible = true
	page.refresh()
	t.ok(page.key(KEY_DOWN) and page.sel == 1, "Down picks the compass row")
	t.ok(page.key(KEY_RIGHT) and hud.settings.groups.compass == "on" and page.picks == 1, "Right sets the compass On (%s)" % [hud.settings.groups])
	t.ok(page.key(KEY_RIGHT) and page.picks == 1, "Right at On changes nothing")
	for i in 20:
		page.key(KEY_DOWN)
	t.ok(page.sel == 11 and str(page.info().selId) == "reducedMotion", "Down stops on the last row (%s)" % page.info().selId)
	t.ok(not page.key(KEY_H), "other keys are not the page's")
	var rows: Array = page.info().rows
	t.ok(rows.size() == 12 and (rows[0].choices as Array).size() == 3 and (rows[11].choices as Array).size() == 2, "12 rows, three choices a group row, two for reduced motion")
	page.queue_free()
	hud.queue_free()
	await tree.process_frame
	Check.remove_tree(dir)


func test_hud_files_under_limit() -> void:
	var counts := {}
	for f in DirAccess.get_files_at("res://ui/hud"):
		if f.ends_with(".gd"):
			var text := FileAccess.get_file_as_string("res://ui/hud/" + f)
			var n := text.count("\n") + (0 if text.ends_with("\n") else 1)
			counts[f] = n
			t.ok(n <= LIMIT, "%s has %d lines (limit %d)" % [f, n, LIMIT])
	print("hud file lines: ", counts)
	t.ok(int(counts.get("hud.gd", 9999)) < LIMIT - 50, "hud.gd keeps room under the limit (%d)" % int(counts.get("hud.gd", 0)))
