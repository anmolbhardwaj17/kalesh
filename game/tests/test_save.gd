## The save core (P2-1064, game/core/save.gd): three different lead states round trip with 0 differences, a new game
## holds all three leads and the 4 slice districts, a truncated save loads the last good autosave with exactly one
## warning and no error, a newer version is kept as .bak and refused, the ledger refuses a balance below zero and keeps
## 20 entries per lead, migrations lift an older save, registered parts round trip, writes leave no temp file.
extends RefCounted

const Check := preload("res://tests/check.gd")
const Save := preload("res://core/save.gd")
const SaveService := preload("res://core/save_service.gd")

var t
var tree: SceneTree


## Counts the engine's warnings and errors while a block runs (the debug server's logger skips warnings; this one
## counts both).
class Counter extends Logger:
	var warnings := 0
	var errors := 0
	var _m := Mutex.new()

	func _log_error(_function: String, _file: String, _line: int, _code: String, _rationale: String,
			_editor_notify: bool, error_type: int, _script_backtraces: Array[ScriptBacktrace]) -> void:
		_m.lock()
		if error_type == Logger.ERROR_TYPE_WARNING:
			warnings += 1
		else:
			errors += 1
		_m.unlock()

	func _log_message(_message: String, _error: bool) -> void:
		pass


func _save(name: String) -> Save:
	return Save.new(Check.tmp_dir(name), "slot")


## Every leaf that differs between two values (numbers compare by value: JSON reads ints back as floats).
static func diff(a: Variant, b: Variant, path := "") -> Array[String]:
	var out: Array[String] = []
	var num := func(v: Variant) -> bool: return v is int or v is float
	if num.call(a) and num.call(b):
		if not is_equal_approx(float(a), float(b)):
			out.append("%s: %s vs %s" % [path, a, b])
		return out
	if typeof(a) != typeof(b):
		out.append("%s: type %s vs %s" % [path, type_string(typeof(a)), type_string(typeof(b))])
		return out
	if a is Dictionary:
		var keys := {}
		for k: Variant in a:
			keys[k] = true
		for k: Variant in b:
			keys[k] = true
		for k: Variant in keys:
			if not (a as Dictionary).has(k) or not (b as Dictionary).has(k):
				out.append("%s.%s: only on one side" % [path, k])
			else:
				out.append_array(diff(a[k], b[k], "%s.%s" % [path, k]))
		return out
	if a is Array:
		if (a as Array).size() != (b as Array).size():
			out.append("%s: %d items vs %d" % [path, (a as Array).size(), (b as Array).size()])
			return out
		for i in (a as Array).size():
			out.append_array(diff(a[i], b[i], "%s[%d]" % [path, i]))
		return out
	if a != b:
		out.append("%s: %s vs %s" % [path, a, b])
	return out


## Three different lead states, written, loaded and compared field by field with 0 differences.
func test_round_trip_three_leads() -> void:
	var s := _save("save_round_trip")
	s.new_game()
	t.ok(s.apply_lead("driver", {"place": {"block": "centre", "x": 712.375, "y": 1.25, "z": -4655.5, "heading": 187.0},
		"vehicle": {"id": "auto", "health": 640.5}, "health": 72.0, "wanted": 0,
		"chapter": {"act": 1, "next": "M02", "done": ["M01"]}}), "driver fields apply")
	t.ok(s.apply_lead("meera", {"place": {"block": "centre", "x": 120.0, "y": 0.5, "z": -2210.25, "heading": 90.0},
		"vehicle": {"id": "patrol_car", "health": 1000.0}, "health": 100.0, "wanted": 0, "weapons": ["lathi"],
		"chapter": {"act": 1, "next": "M03", "done": []}}), "cop fields apply by look id")
	t.ok(s.apply_lead("fixer", {"place": {"block": "centre", "x": -55.5, "y": 2.0, "z": 410.0, "heading": 300.5},
		"vehicle": {"id": "", "health": 0.0}, "health": 35.5, "wanted": 3, "weapons": ["knife", "pistol"]}), "fixer fields apply")
	t.ok(s.ledger("driver", 450, "fare"), "driver earns a fare")
	t.ok(s.ledger("driver", -120, "fuel"), "driver buys fuel")
	t.ok(s.ledger("fixer", 2500, "job"), "fixer is paid")
	s.set_lead("fixer")
	s.set_flag("m01_bag_left", true)
	s.record_mission("M01", 312.5, "silver")
	s.open_district("RL")
	s.set_checkpoint({"mission": "M02", "id": "cp2", "lead": "driver", "place": {"block": "centre", "x": 1.0, "z": 2.0}})
	s.add_playtime(1234.5)
	t.ok(s.save(), "save writes (%s)" % s.last_error)
	var want: Dictionary = s.data.duplicate(true)
	var r := Save.new(s.dir, "slot")
	t.ok(r.load(), "load reads it back (%s)" % r.last_error)
	var d := diff(want, r.data)
	t.ok(d.is_empty(), "0 differences field by field (%d: %s)" % [d.size(), ", ".join(d.slice(0, 5))])
	for l in Save.LEADS:
		var dl := diff(s.state_of(l), r.state_of(l))
		t.ok(dl.is_empty(), "%s state is the same after load (%s)" % [l, ", ".join(dl)])
	t.ok(r.money("driver") == 300 + 450 - 120 and r.data.leads.driver.money is int, "money comes back as a whole number")
	t.ok(r.state_of("fixer").weapons == ["knife", "pistol"] and r.data.lead == "fixer", "weapons and the active lead load")
	t.ok(not FileAccess.file_exists(s.main_path() + ".tmp"), "the atomic write leaves no temp file")


## A new game holds all three leads and the 4 slice districts.
func test_new_game() -> void:
	var s := _save("save_new")
	s.new_game()
	t.ok(s.data.leads.size() == 3, "three leads")
	for l in ["driver", "cop", "fixer"]:
		var st := s.state_of(l)
		t.ok(not st.is_empty() and st.has("place") and st.has("vehicle") and st.has("money") and st.has("health")
			and st.has("wanted") and st.has("chapter") and st.has("weapons"), "%s holds place, vehicle, money, health, wanted, weapons, chapter" % l)
	t.ok(s.data.shared.districts == ["PD", "ST", "CP", "IT"], "the slice opens Purani Dilli, Station, Connaught Place, ITO (%s)" % [s.data.shared.districts])
	for c in ["PD", "ST", "CP", "IT"]:
		t.ok(s.is_open(c), "%s is open" % c)
	t.ok(not s.is_open("GG"), "Gurugram is not open in a new game")
	t.ok(s.state_of("bittu").look == "bittu" and s.state_of("nobody").is_empty(), "look ids pick a lead, an unknown id is empty")
	var p := s.to_progress()
	t.ok(p.leads.size() == 3 and p.districts.size() == 4 and p.version == Save.VERSION and p.lastSave == null, "to_progress reports a new game")
	t.ok(not s.load(), "no file: load is false (a new game)")
	t.ok(s.warnings.is_empty(), "no file is no warning")


## A truncated save loads the last good autosave with exactly 1 warning and 0 errors; the damaged file is kept.
func test_truncated_loads_autosave() -> void:
	var s := _save("save_truncated")
	s.new_game()
	s.apply_lead("driver", {"place": {"block": "centre", "x": 10.0, "z": -20.0, "heading": 45.0}})
	s.ledger("driver", 100, "fare")
	t.ok(s.autosave("vehicle_exit"), "autosave writes")
	var good: Dictionary = s.data.duplicate(true)
	s.ledger("driver", 50, "tip")
	t.ok(s.save(), "the main save writes (newer seq)")
	var text := FileAccess.get_file_as_string(s.main_path())
	var f := FileAccess.open(s.main_path(), FileAccess.WRITE)
	f.store_string(text.left(text.length() / 2))
	f.close()
	var c := Counter.new()
	OS.add_logger(c)
	var r := Save.new(s.dir, "slot")
	var ok := r.load()
	OS.remove_logger(c)
	t.ok(ok, "the autosave loads (%s)" % r.last_error)
	t.ok(c.warnings == 1 and r.warnings.size() == 1, "exactly 1 warning (engine %d, save %d: %s)" % [c.warnings, r.warnings.size(), r.warnings])
	t.ok(c.errors == 0, "0 errors (%d)" % c.errors)
	t.ok(r.last_load.file == s.auto_path() and r.data.reason == "vehicle_exit", "it is the autosave (%s)" % r.last_load.file)
	t.ok(diff(good, r.data).is_empty(), "the autosave's state, field by field (%s)" % [diff(good, r.data)])
	t.ok(FileAccess.file_exists(s.main_path() + ".bak") and not FileAccess.file_exists(s.main_path()), "the damaged file is kept as .bak")
	t.ok(r.money("driver") == 400, "money from the autosave (%d)" % r.money("driver"))
	# a file of other damage: not an object, no version, empty
	for bad in ["[1, 2]", "{\"leads\": {}}", ""]:
		var s2 := _save("save_damaged_kind")
		s2.new_game()
		s2.autosave("timer")
		var g := FileAccess.open(s2.main_path(), FileAccess.WRITE)
		g.store_string(bad)
		g.close()
		var r2 := Save.new(s2.dir, "slot")
		t.ok(r2.load() and r2.warnings.size() == 1, "a damaged file (%s) falls back to the autosave with one warning" % bad.left(12))


## A file of a higher version is kept as .bak and refused with a clear message.
func test_newer_version_refused() -> void:
	var s := _save("save_newer")
	s.new_game()
	s.save()
	var d: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(s.main_path()))
	d.version = Save.VERSION + 1
	var f := FileAccess.open(s.main_path(), FileAccess.WRITE)
	f.store_string(JSON.stringify(d))
	f.close()
	var c := Counter.new()
	OS.add_logger(c)
	var r := Save.new(s.dir, "slot")
	var ok := r.load()
	OS.remove_logger(c)
	t.ok(not ok and r.refused, "a newer save is refused")
	t.ok(r.last_error.contains("newer") and r.last_error.contains("version %d" % (Save.VERSION + 1)) and r.last_error.contains(".bak"),
		"the message says why and where the file is (%s)" % r.last_error)
	t.ok(FileAccess.file_exists(s.main_path() + ".bak") and not FileAccess.file_exists(s.main_path()), "kept as .bak")
	t.ok(c.errors == 0, "no engine error (%d)" % c.errors)
	t.ok(r.to_progress().refused, "progress says refused")


## Ledger: a spend below zero is refused, the last 20 entries per lead are kept, money moves only through it.
func test_ledger() -> void:
	var s := _save("save_ledger")
	s.new_game()
	var start := s.money("driver")
	t.ok(not s.ledger("driver", -(start + 1), "bribe"), "a spend below zero is refused")
	t.ok(s.money("driver") == start and s.state_of("driver").ledger.is_empty(), "a refused spend leaves no trace")
	t.ok(s.ledger("driver", -start, "rent"), "a spend to exactly zero is taken")
	t.ok(s.money("driver") == 0, "balance 0")
	t.ok(not s.ledger("driver", -1, "chai"), "nothing to spend at zero")
	t.ok(not s.ledger("driver", 0, "fare") and not s.ledger("driver", 5, "Two words") and not s.ledger("driver", 5, ""), "zero and a bad reason are refused")
	t.ok(not s.apply_lead("driver", {"money": 99999}), "money cannot be set past the ledger")
	t.ok(not s.apply_lead("driver", {"ledger": []}), "the ledger cannot be set")
	var taken := 0
	for i in 30:
		taken += 1 if s.ledger("driver", 10 + i, "fare") else 0
	t.ok(taken == 30, "30 fares taken (%d)" % taken)
	var book: Array = s.state_of("driver").ledger
	t.ok(book.size() == Save.LEDGER_KEEP, "the last 20 entries are kept (%d)" % book.size())
	t.ok(int(book.back().d) == 39 and int(book.front().d) == 20, "the newest 20 (first %d, last %d)" % [int(book.front().d), int(book.back().d)])
	t.ok(int(book.back().bal) == s.money("driver"), "the last entry carries the balance")
	t.ok(s.state_of("cop").ledger.is_empty() and s.money("cop") == 1500, "another lead's money is its own")
	t.ok(s.ledger("cop", 200, "salary") and s.state_of("cop").ledger.size() == 1, "per lead ledgers")
	t.ok(s.save() and Save.new(s.dir, "slot").load(), "ledger saves")
	var r := Save.new(s.dir, "slot")
	r.load()
	t.ok(r.state_of("driver").ledger.size() == 20 and r.money("driver") == s.money("driver"), "the ledger loads with 20 entries")


## The migration hook lifts an older save; a missing step refuses with a message.
func test_migration() -> void:
	var s := _save("save_migrate")
	var old := Save.fresh()
	old.version = 0
	old.leads.driver.erase("weapons")
	old["oldField"] = "kept"
	var f := FileAccess.open(s.main_path(), FileAccess.WRITE)
	f.store_string(JSON.stringify(old))
	f.close()
	var r := Save.new(s.dir, "slot")
	t.ok(not r.load() and r.last_error.contains("no migration from save version 0"), "no step: refused (%s)" % r.last_error)
	var r2 := Save.new(s.dir, "slot")
	r2.migrations[0] = func(d: Dictionary) -> Dictionary:
		d["migratedNote"] = "v0 to v1"
		return d
	t.ok(r2.load(), "with a step it loads (%s)" % r2.last_error)
	t.ok(r2.data.version == Save.VERSION and r2.data.migratedNote == "v0 to v1" and r2.last_load.migratedFrom == 0, "the step ran")
	t.ok(r2.state_of("driver").weapons == [], "a field the old save lacked is filled")


## Other systems register a get and set pair: their part saves and loads without editing save.gd.
func test_parts() -> void:
	var s := _save("save_parts")
	s.new_game()
	var box := {"v": {"m01": {"stage": 3}}}
	s.register("missions", func() -> Variant: return box.v, func(v: Variant) -> void: box.v = v if v != null else {})
	t.ok(box.v.is_empty(), "a new game hands null to the setter (an empty part)")
	box.v = {"m01": {"stage": 3}}
	t.ok(s.save(), "save")
	var got := {"v": null}
	var r := Save.new(s.dir, "slot")
	r.register("missions", func() -> Variant: return got.v, func(v: Variant) -> void: got.v = v)
	t.ok(r.load(), "load")
	t.ok(got.v is Dictionary and int(got.v.m01.stage) == 3, "the part comes back through its setter (%s)" % [got.v])
	var late := {"v": null}
	r.register("late", func() -> Variant: return 1, func(v: Variant) -> void: late.v = v)
	t.ok(late.v == null and r.to_progress().parts.has("late"), "a part registered after the load gets its stored value (none)")


## Mission bests keep the best time and medal; autosave reasons are words.
func test_shared_and_reasons() -> void:
	var s := _save("save_shared")
	s.new_game()
	t.ok(s.record_mission("M01", 300.0, "bronze"), "first pass")
	t.ok(s.record_mission("M01", 280.0, ""), "a faster time")
	t.ok(not s.record_mission("M01", 400.0, "bronze"), "slower with the same medal is no better")
	t.ok(s.record_mission("M01", 500.0, "gold"), "a better medal")
	var m: Dictionary = s.data.shared.missions.M01
	t.ok(is_equal_approx(float(m.bestS), 280.0) and m.medal == "gold" and int(m.passes) == 4, "best 280 s and gold over 4 passes (%s)" % [m])
	var c := Counter.new()
	OS.add_logger(c)
	t.ok(not s.autosave("Bad Reason"), "an autosave reason must be a word")
	OS.remove_logger(c)
	t.ok(c.errors == 0 and c.warnings == 1, "a bad reason is one warning, no error")
	t.ok(s.autosave("mission_end") and s.last_write.ok and s.last_write.kind == "autosave" and int(s.last_write.bytes) > 500, "autosave writes (%s)" % [s.last_write])
	t.ok(FileAccess.file_exists(s.auto_path()) and not FileAccess.file_exists(s.main_path()), "an autosave writes only the autosave file")


## P2-1077: the harness save fixture m01 is the state after M01 (passed once, the fare in the ledger, the bag flag),
## to_progress lists the flags set, and an unknown fixture changes nothing.
func test_fixture_m01() -> void:
	var s := _save("save_fixture")
	t.ok(not s.apply_fixture("nope") and s.data.shared.missions.is_empty(), "an unknown fixture changes nothing")
	t.ok(s.apply_fixture("m01"), "the m01 fixture applies")
	var p := s.to_progress()
	t.ok(int(p.missions.M01.passes) == 1 and float(p.missions.M01.bestS) > 0.0, "M01 passed once with a best (%s)" % [p.missions])
	t.ok(s.money("driver") == 300 + 450 and s.state_of("driver").ledger.back().why == "mission_m01", "the fare is in the ledger")
	t.ok("m01_bag" in p.flagsSet and "m01_done" in p.flagsSet and p.flags == 3, "the bag flag is set (%s)" % [p.flagsSet])
	t.ok(s.save(), "the fixture saves")
	var r := Save.new(s.dir, "slot")
	t.ok(r.load() and r.flag("m01_bag") == true and int(r.data.shared.missions.M01.passes) == 1, "and loads back")
	t.ok(SaveService.fixture_arg(PackedStringArray(["--verify", "--save-fixture=m01"])) == "m01"
		and SaveService.fixture_arg(PackedStringArray(["--verify"])) == "", "the --save-fixture arg")
	# P2-1141: the --save-continue=<slot> arg names an earlier run's kept folder; anything but a plain name is refused
	t.ok(SaveService.continue_arg(PackedStringArray(["--verify", "--save-continue=4821"])) == "4821"
		and SaveService.continue_arg(PackedStringArray(["--save-continue=a_b-9"])) == "a_b-9"
		and SaveService.continue_arg(PackedStringArray(["--verify"])) == ""
		and SaveService.continue_arg(PackedStringArray(["--save-continue="])) == ""
		and SaveService.continue_arg(PackedStringArray(["--save-continue=../saves"])) == ""
		and SaveService.continue_arg(PackedStringArray(["--save-continue=" + "x".repeat(41)])) == "", "the --save-continue arg")
