## The line player and the subtitle (P2-1071, GAMEPLAY_TRACK.md GP-8): the pure logic of game/missions/lines_model.gd
## (a set of 4 lines plays in order on its sec timings, a mission line cuts a bark, barks never wait, a missing id
## shows its key and counts one warning, stop), the line set check over every set in game/data/lines, the mission
## schema's `say` and the subtitle's place (bottom centre, off the prompt and the start card).
extends RefCounted

const Model := preload("res://missions/lines_model.gd")
const Subs := preload("res://ui/hud/subtitles.gd")
const Schema := preload("res://missions/mission_schema.gd")
const DT := 1.0 / 60.0

var t
var tree: SceneTree


static func _fixture() -> Dictionary:
	var j := JSON.new()
	j.parse(FileAccess.get_file_as_string("res://data/lines/fixture.json"))
	return Model.index(j.data)


## A model whose events are logged with the sim time they came at.
static func _logged(m: Model, log: Array, clock: Array) -> void:
	m.sink = func(type: String, d: Dictionary) -> void: log.append({"type": type, "t": clock[0], "id": str(d.get("id", "")), "d": d})


static func _run(m: Model, seconds: float, clock: Array) -> void:
	for i in int(round(seconds / DT)):
		clock[0] += DT
		m.step(DT)


func test_four_lines_in_order_on_their_timings() -> void:
	var lines := _fixture()
	var ids := ["drv0_go_1", "drv0_go_2", "drv0_go_3", "drv0_go_4"]
	var m := Model.new()
	var log: Array = []
	var clock := [0.0]
	_logged(m, log, clock)
	var want := 0.0
	var starts: Array[float] = []
	for id in ids:
		starts.append(want)
		want += float(lines[id].sec)
		t.ok(m.play(lines[id], Model.MISSION), "%s plays or waits" % id)
	_run(m, want + 1.0, clock)
	var got := log.filter(func(e: Dictionary) -> bool: return e.type == "dialogue:line")
	t.ok(got.map(func(e: Dictionary) -> String: return e.id) == ids, "the 4 lines start in order (%s)" % [got.map(func(e: Dictionary) -> String: return e.id)])
	for i in mini(got.size(), 4):
		t.near(float(got[i].t), starts[i], 0.1, "%s starts at %.2f s" % [ids[i], starts[i]])
	var end := log.filter(func(e: Dictionary) -> bool: return e.type == "dialogue:end")
	t.ok(end.size() == 1, "one dialogue:end after the last line")
	if end.size() == 1:
		t.near(float(end[0].t), want, 0.1, "the last line ends at %.2f s" % want)
	t.ok(m.current.is_empty() and m.queue.is_empty(), "nothing left playing")
	t.ok(str(got[0].d.romanized) == "Chalo, aaj ka pehla chakkar." and str(got[0].d.en) != "" and str(got[0].d.voice).begins_with("vo_"),
		"the event carries the romanized line, the English row and the voice id")


func test_mission_line_cuts_a_bark() -> void:
	var lines := _fixture()
	var m := Model.new()
	var log: Array = []
	var clock := [0.0]
	_logged(m, log, clock)
	t.ok(m.play(lines.bark_careful, Model.BARK), "a bark plays into silence")
	_run(m, 0.5, clock)
	t.ok(m.play(lines.drv0_stop_1, Model.MISSION), "a mission line plays over it")
	t.ok(str(m.current.id) == "drv0_stop_1" and m.cuts == 1, "the mission line is on at once, the bark cut")
	var cut := log.filter(func(e: Dictionary) -> bool: return e.type == "dialogue:cut")
	t.ok(cut.size() == 1 and str(cut[0].d.id) == "bark_careful" and str(cut[0].d.by) == "drv0_stop_1", "dialogue:cut names the bark and the line")
	t.ok(not m.play(lines.bark_horn, Model.BARK) and m.dropped == 1, "a bark while a line plays is dropped, never queued")
	t.ok(m.play(lines.drv0_go_1, Model.TALK) and m.queue.size() == 1, "talk under a mission line waits")
	t.ok(m.play(lines.drv0_go_2, Model.MISSION) and str(m.queue[0].id) == "drv0_go_2", "a mission line waits before talk")
	_run(m, 3.1, clock)
	t.ok(str(m.current.id) == "drv0_go_2", "the queued mission line comes next")
	# a mission line cutting talk clears the talk waiting
	var m2 := Model.new()
	m2.play(lines.drv0_go_1, Model.TALK)
	m2.play(lines.drv0_go_2, Model.TALK)
	m2.play(lines.drv0_stop_1, Model.MISSION)
	t.ok(str(m2.current.id) == "drv0_stop_1" and m2.queue.is_empty(), "a mission line clears the talk waiting behind the cut")


func test_missing_line_shows_its_key() -> void:
	var m := Model.new()
	var log: Array = []
	var clock := [0.0]
	_logged(m, log, clock)
	t.ok(m.play(Model.missing_line("fixture", "no_such_line"), Model.TALK), "a missing line still plays")
	t.ok(m.warnings == 1, "one warning counted (%d)" % m.warnings)
	t.ok(str(m.current.romanized) == "fixture.no_such_line" and str(m.current.en) == "" and bool(m.current.missing),
		"its line row is its key, no English row")
	t.ok(log.size() == 1 and bool(log[0].d.missing), "dialogue:line says missing")
	_run(m, Model.MISSING_SEC + 0.1, clock)
	t.ok(m.current.is_empty(), "it goes after %.1f s" % Model.MISSING_SEC)


func test_stop() -> void:
	var lines := _fixture()
	var m := Model.new()
	m.play(lines.drv0_go_1, Model.MISSION)
	m.play(lines.drv0_go_2, Model.MISSION)
	m.stop(Model.MISSION)
	t.ok(m.current.is_empty() and m.queue.is_empty(), "stop clears the mission lines")
	m.play(lines.bark_horn, Model.BARK)
	m.stop(Model.MISSION)
	t.ok(str(m.current.get("id", "")) == "bark_horn", "stopping mission lines leaves a bark")


func test_sets_validate() -> void:
	var dir := DirAccess.open("res://data/lines")
	t.ok(dir != null, "game/data/lines exists")
	var n := 0
	for f in dir.get_files() if dir != null else PackedStringArray():
		if not f.ends_with(".json"):
			continue
		n += 1
		var j := JSON.new()
		t.ok(j.parse(FileAccess.get_file_as_string("res://data/lines/" + f)) == OK, "%s is JSON" % f)
		var errs := Model.validate(j.data)
		t.ok(errs.is_empty(), "%s passes the line check (%s)" % [f, errs])
	t.ok(n >= 1, "%d line sets" % n)
	var bad := {"lines": [{"id": "a", "speaker": "B", "hi": "x", "romanized": "x", "hinglish": "x", "en": "x", "sec": 0.1, "voice": "v"},
		{"id": "a", "speaker": "", "hi": "x", "romanized": "x", "hinglish": "x", "en": "x", "sec": 2, "voice": "v"}]}
	var errs := Model.validate(bad)
	t.ok(errs.size() == 3, "a short sec, an empty speaker and a twice used id are refused (%s)" % [errs])
	t.ok(Model.validate({"x": 1}).size() == 1, "a set without lines is refused")


func test_mission_say_schema() -> void:
	var d: Variant = Schema.read("DRV0")
	t.ok(d is Dictionary and Schema.check(d).is_empty(), "DRV0 with its say lines passes the schema")
	var lines := _fixture()
	for o: Dictionary in d.objectives:
		if o.has("say"):
			for id: Variant in o.say.ids:
				t.ok(lines.has(str(id)), "DRV0 line %s is in the fixture set" % id)
	var bad: Dictionary = d.duplicate(true)
	bad.objectives[0]["say"] = {"set": "fixture", "ids": []}
	t.ok(Schema.check(bad).map(func(e: Dictionary) -> String: return e.rule) == ["say"], "an empty say is refused")


func test_subtitle_place() -> void:
	var screen := Vector2(1920, 1080)
	var size := Vector2(600, 100)
	var none: Array[Rect2] = []
	var p := Subs.place(size, screen, 1.0, none)
	t.ok(p == Vector2(660, 1080 - Subs.BOTTOM - 100), "bottom centre, %d px over the bottom edge (%s)" % [Subs.BOTTOM, p])
	# a prompt at the fallback place (bottom centre, 120 px up) and the start card above it
	var prompt := Rect2(860, 840, 200, 70)
	var avoid: Array[Rect2] = [prompt]
	p = Subs.place(size, screen, 1.0, avoid)
	t.ok(not Rect2(p, size).intersects(prompt) and p.y + size.y <= prompt.position.y, "it moves up above the prompt (%s)" % p)
	var card := Rect2(760, 740, 400, 80)
	avoid.append(card)
	p = Subs.place(size, screen, 1.0, avoid)
	t.ok(not Rect2(p, size).intersects(prompt) and p.y >= 720.0,
		"above the prompt, never into the centre third (P2-1099: top at 720 or lower, %s)" % p)
	t.ok(Subs.place(size, screen, 1.0, none, 930.0) == Vector2(660, 830), "on a raised base line its bottom edge sits on it (P2-1099)")
	var off: Array[Rect2] = [Rect2(64, 700, 300, 300)]
	t.ok(Subs.place(size, screen, 1.0, off) == Vector2(660, 1080 - Subs.BOTTOM - 100), "a rect off to the side does not move it")
	t.ok(preload("res://ui/hud/hud_style.gd").px("caption") >= 15, "the caption is 15 px or more at 1080p")
