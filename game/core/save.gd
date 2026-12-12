## The save core (P2-1064, GAMEPLAY_TRACK.md GP-1; GAME.md "Characters and save", TECH.md "Save"). A pure module: no
## scene, node or autoload access, only its own folder on disk. game/core/save_service.gd (autoload SaveGame) feeds it
## from the play scene; tests drive it directly with a folder of their own.
##
## One save per profile in `dir` (user://saves/ by default): <profile>.json from save(), <profile>.auto.json from
## autosave(reason). Each holds a version number and a write counter (seq); load() takes the valid file with the higher
## seq. All three leads (driver, cop, fixer) are in every save from the first new_game(): place (frame block id, block
## metres x y z, compass heading in degrees), vehicle {id, health}, money, health, wanted, weapons, chapter progress
## and the last 20 ledger entries. Shared: mission flags, best time and medal per mission, opened districts, the last
## checkpoint and the playtime.
##
## Money moves only through ledger(lead, delta, reason): it refuses a balance below zero and keeps LEDGER_KEEP entries
## per lead. apply_lead() changes every other field of a lead and refuses money and ledger keys.
##
## Writes are atomic: the JSON goes to <file>.tmp, then a rename over the file. A damaged file (truncated, not JSON,
## not an object, no version) is renamed <file>.bak and the other file loads with exactly one warning. A file with a
## higher version than VERSION is renamed <file>.bak and refused (load() returns false, `last_error` says why). An
## older version runs through `migrations` (from version -> Callable(Dictionary) -> Dictionary), one step at a time.
## Warnings go through push_warning (never push_error: a console error fails verification) and into `warnings`.
##
## Other systems keep their own part of the save without editing this file: register(name, getter, setter). save and
## autosave store getter.call() under parts[name]; load and register hand the stored value (or null) to the setter.
##
## Player settings (P2-1148, the HUD page of the pause menu): <profile>.settings.json beside the save, {version, <part>:
## {...}}, read by load_settings() at boot and written at once (atomic) by set_settings(part, value): a settings
## choice is not a save of the game, so it never touches seq or the save files. A damaged file is kept as .bak.
extends RefCounted

const VERSION := 1
const LEADS: Array[String] = ["driver", "cop", "fixer"]
## The look id of each lead (game/characters/leads.gd).
const LOOKS := {"driver": "bittu", "cop": "meera", "fixer": "danny"}
## The districts the vertical slice opens (GAMEPLAY_TRACK.md section 2; block_sheet.json district codes): Purani
## Dilli, Station, Connaught Place, ITO.
const SLICE_DISTRICTS: Array[String] = ["PD", "ST", "CP", "IT"]
const LEDGER_KEEP := 20
## Starting money in rupees (Claude call 2026-12-09, decisions.md): money is soft, it never blocks the story.
const START_MONEY := {"driver": 300, "cop": 1500, "fixer": 800}
## Where each lead starts: the slice's spawn pins (game/data/spawn_pins.json); the place is empty until the scene
## writes one (block "" means "not placed yet": the game uses the pin).
const START_PIN := {"driver": "pd01_auto_stand", "cop": "cp_auto_stand", "fixer": "cp_auto_stand"}
const START_VEHICLE := {"driver": "auto", "cop": "patrol_car", "fixer": ""}
const VEHICLE_HEALTH := 1000.0
const BODY_HEALTH := 100.0
const MEDALS: Array[String] = ["", "bronze", "silver", "gold"]
const REASON_RE := "^[a-z][a-z0-9_]{0,31}$"

var dir := "user://saves/"
var profile := "default"
## The whole save (see fresh()).
var data: Dictionary = {}
## Every warning of this module since it was made, in order.
var warnings: Array[String] = []
## Why the last load, save or ledger call failed ("" after a success).
var last_error := ""
## True when the last load() refused a file of a newer version.
var refused := false
## The last write: {kind: save or autosave, reason, ok, seq, file, bytes} (empty before the first).
var last_write: Dictionary = {}
## The last load: {ok, file, seq, version, damaged: [files kept as .bak], migrated_from} (empty before the first).
var last_load: Dictionary = {}
## version -> Callable(Dictionary) -> Dictionary: lifts a save from that version to the next.
var migrations: Dictionary = {}
## name -> [getter, setter] of the systems that keep a part of the save.
var parts: Dictionary = {}
## The player settings by part (P2-1148): {hud: {...}}; {} before load_settings() or with no file.
var settings: Dictionary = {}

var _re := RegEx.create_from_string(REASON_RE)


func _init(folder := "user://saves/", profile_id := "default") -> void:
	dir = folder if folder.ends_with("/") else folder + "/"
	profile = profile_id
	data = fresh()


# ---------------------------------------------------------------- the save shape


## A new game: all three leads at their start, the slice districts open, nothing played.
static func fresh() -> Dictionary:
	var leads := {}
	for l in LEADS:
		leads[l] = fresh_lead(l)
	return {
		"version": VERSION, "seq": 0, "kind": "new", "reason": "new_game", "savedAt": "",
		"lead": "driver",
		"leads": leads,
		"shared": {
			"flags": {},
			"missions": {},
			"districts": SLICE_DISTRICTS.duplicate(),
			"checkpoint": null,
			"playtimeS": 0.0,
			"hints": {},
			"markers": [],
		},
		"parts": {},
	}


static func fresh_lead(lead: String) -> Dictionary:
	return {
		"look": LOOKS[lead],
		"place": {"block": "", "x": 0.0, "y": 0.0, "z": 0.0, "heading": 0.0, "pin": START_PIN[lead]},
		"vehicle": {"id": START_VEHICLE[lead], "health": VEHICLE_HEALTH},
		"money": int(START_MONEY[lead]),
		"health": BODY_HEALTH,
		"wanted": 0,
		"weapons": [],
		"chapter": {"act": 1, "next": "", "done": []},
		"ledger": [],
	}


## A harness save (P2-1077, SaveGame --save-fixture=<name>): the state a player has after the named story point, so a
## play script can start the next mission from a saved game. "m01": M01 passed (a silver 9:40, fare Rs 450 in the
## ledger, the flags m01_done, mission_paid_m01 and m01_bag). Empty for an unknown name.
func apply_fixture(name: String) -> bool:
	match name:
		"m01":
			new_game()
			record_mission("M01", 580.0, "silver")
			ledger("driver", 450, "mission_m01")
			for f in ["mission_paid_m01", "m01_done", "m01_bag"]:
				set_flag(f, true)
			data.reason = "fixture_m01"
			return true
	return false


## The lead id for a lead or a look id ("bittu" is "driver"); "" when neither.
static func lead_id(who: String) -> String:
	if who in LEADS:
		return who
	for l in LEADS:
		if LOOKS[l] == who:
			return l
	return ""


# ---------------------------------------------------------------- calls


func new_game() -> void:
	data = fresh()
	refused = false
	last_error = ""
	_push_parts()


## Loads the profile: the valid file with the higher seq of <profile>.json and <profile>.auto.json, migrated to
## VERSION. A damaged file is kept as .bak and the other loads with one warning; a newer file is kept as .bak and
## refused. Returns true when a save loaded. No file at all is a new game (false, no warning).
func load() -> bool:
	refused = false
	last_error = ""
	var damaged: Array[String] = []
	var found: Array[Dictionary] = []
	for f in [main_path(), auto_path()]:
		var r := _read(f)
		if r.state == "missing":
			continue
		if r.state == "damaged":
			_keep_bak(f)
			damaged.append("%s (%s)" % [f.get_file(), r.why])
			continue
		if int(r.data.version) > VERSION:
			_keep_bak(f)
			refused = true
			last_error = ("%s was written by a newer Kalesh (save version %d, this game reads up to %d): kept as %s "
				+ "and not loaded.") % [f.get_file(), int(r.data.version), VERSION, f.get_file() + ".bak"]
			_warn(last_error)
			data = fresh()
			last_load = {"ok": false, "file": f, "refused": true}
			return false
		r.file = f
		found.append(r)
	if found.is_empty():
		data = fresh()
		if damaged.is_empty():
			last_load = {"ok": false, "file": "", "missing": true}
			return false
		last_error = "the save is damaged (%s), kept as .bak; no good autosave, so a new game starts." % ", ".join(damaged)
		_warn(last_error)
		last_load = {"ok": false, "file": "", "damaged": damaged}
		return false
	found.sort_custom(func(a: Dictionary, b: Dictionary) -> bool: return int(a.data.get("seq", 0)) > int(b.data.get("seq", 0)))
	var pick: Dictionary = found[0]
	var from_v := int(pick.data.version)
	var lifted: Variant = _migrate(pick.data)
	if lifted == null:
		data = fresh()
		_warn(last_error)
		last_load = {"ok": false, "file": pick.file, "migrateFailed": true}
		return false
	data = _fill(lifted)
	if not damaged.is_empty():
		_warn("the save is damaged (%s), kept as .bak; loaded %s (%s, seq %d)." % [", ".join(damaged), pick.file.get_file(),
			str(data.get("reason", "")), int(data.seq)])
	last_load = {"ok": true, "file": pick.file, "seq": int(data.seq), "version": VERSION, "damaged": damaged,
		"migratedFrom": from_v if from_v != VERSION else null}
	_push_parts()
	return true


## The player's own save (the pause menu later): <profile>.json.
func save() -> bool:
	return _write_kind(main_path(), "save", "manual")


## An autosave after a mission, at a switch or on a timer: <profile>.auto.json. `reason` is a word (a to z, 0 to 9, _).
func autosave(reason: String) -> bool:
	if not _re.search(reason):
		last_error = "autosave reason must be a word (a to z, 0 to 9, _), got '%s'" % reason
		_warn(last_error)
		return false
	return _write_kind(auto_path(), "autosave", reason)


## A copy of one lead's state (a lead or look id); an empty dictionary for an unknown lead.
func state_of(lead: String) -> Dictionary:
	var l := lead_id(lead)
	if l == "":
		return {}
	return (data.leads[l] as Dictionary).duplicate(true)


## Changes a lead's fields (place, vehicle, health, wanted, weapons, chapter, look). Money and the ledger move only
## through ledger(); an unknown lead or key is refused. Returns true when every key was taken.
func apply_lead(lead: String, fields: Dictionary) -> bool:
	var l := lead_id(lead)
	if l == "":
		last_error = "no lead '%s'" % lead
		return false
	var rec: Dictionary = data.leads[l]
	for k: String in fields:
		if k == "money" or k == "ledger":
			last_error = "money moves only through ledger(): '%s' refused" % k
			return false
		if not rec.has(k):
			last_error = "a lead has no field '%s'" % k
			return false
	for k: String in fields:
		var v: Variant = fields[k]
		if v is Dictionary and rec[k] is Dictionary:
			var merged: Dictionary = (rec[k] as Dictionary).duplicate(true)
			merged.merge((v as Dictionary).duplicate(true), true)
			rec[k] = merged
		else:
			rec[k] = v.duplicate(true) if (v is Dictionary or v is Array) else v
	last_error = ""
	return true


## The one money call: delta rupees (plus adds, minus spends) for a reason word. Refuses zero, a bad reason and a
## balance below zero (returns false, the balance stays). Keeps the last LEDGER_KEEP entries {d, why, bal, t}.
func ledger(lead: String, delta: int, reason: String) -> bool:
	var l := lead_id(lead)
	if l == "":
		last_error = "no lead '%s'" % lead
		return false
	if delta == 0:
		last_error = "a ledger entry moves money (delta 0 refused)"
		return false
	if not _re.search(reason):
		last_error = "a ledger reason is one word (a to z, 0 to 9, _), got '%s'" % reason
		return false
	var rec: Dictionary = data.leads[l]
	var bal := int(rec.money) + delta
	if bal < 0:
		last_error = "%s has %d, cannot spend %d (%s)" % [l, int(rec.money), -delta, reason]
		return false
	rec.money = bal
	var book: Array = rec.ledger
	book.append({"d": delta, "why": reason, "bal": bal, "t": snappedf(float(data.shared.playtimeS), 0.01)})
	while book.size() > LEDGER_KEEP:
		book.pop_front()
	last_error = ""
	return true


func money(lead: String) -> int:
	var l := lead_id(lead)
	return int(data.leads[l].money) if l != "" else 0


# ---------------------------------------------------------------- shared progress


func set_lead(lead: String) -> void:
	var l := lead_id(lead)
	if l != "":
		data.lead = l


func set_flag(name: String, value: Variant = true) -> void:
	data.shared.flags[name] = value


func flag(name: String, default: Variant = null) -> Variant:
	return data.shared.flags.get(name, default)


## Keeps the best time (lower seconds) and the best medal of a mission; returns true when either improved.
func record_mission(mission: String, seconds: float, medal: String) -> bool:
	var m: Dictionary = data.shared.missions.get(mission, {"bestS": null, "medal": "", "passes": 0})
	var better := false
	if m.bestS == null or seconds < float(m.bestS):
		m.bestS = seconds
		better = true
	if MEDALS.find(medal) > MEDALS.find(str(m.medal)):
		m.medal = medal
		better = true
	m.passes = int(m.passes) + 1
	data.shared.missions[mission] = m
	return better


## How many times the player entered a HUD hint mode (foot, vehicle, map; P2-1100): the hint stack teaches the first
## few entries of each mode. 0 for a mode never entered.
func hint_seen(mode: String) -> int:
	var h: Variant = data.shared.get("hints")
	return int((h as Dictionary).get(mode, 0)) if h is Dictionary else 0


func set_hint_seen(mode: String, n: int) -> void:
	if not (data.shared.get("hints") is Dictionary):
		data.shared["hints"] = {}
	data.shared.hints[mode] = maxi(0, n)


## The player's named map markers (P2-1102, game/ui/map_screen/map_marks.gd): [{id, name, x, z}], at most 5; the map
## screen checks what it reads back.
func markers() -> Array:
	var m: Variant = data.shared.get("markers")
	return m if m is Array else []


func set_markers(list: Array) -> void:
	data.shared["markers"] = list.duplicate(true)


func open_district(code: String) -> void:
	var ds: Array = data.shared.districts
	if not ds.has(code):
		ds.append(code)


func is_open(code: String) -> bool:
	return (data.shared.districts as Array).has(code)


## The last checkpoint: {mission, id, lead, place}; null clears it.
func set_checkpoint(cp: Variant) -> void:
	data.shared.checkpoint = cp.duplicate(true) if cp is Dictionary else null


func add_playtime(dt: float) -> void:
	data.shared.playtimeS = float(data.shared.playtimeS) + dt


## Keeps a system's part of the save. The stored value (or null) goes to the setter at once and after every load.
func register(name: String, getter: Callable, setter: Callable) -> void:
	parts[name] = [getter, setter]
	setter.call((data.parts as Dictionary).get(name))


func unregister(name: String) -> void:
	parts.erase(name)


## What state().progress reports (docs/GAME_HOOKS.md "Save and progress"): small, read every frame.
func to_progress() -> Dictionary:
	var leads := {}
	for l in LEADS:
		var r: Dictionary = data.leads[l]
		var book: Array = r.ledger
		leads[l] = {"look": r.look, "place": r.place, "vehicle": r.vehicle, "money": int(r.money), "health": r.health,
			"wanted": int(r.wanted), "weapons": (r.weapons as Array).duplicate(true), "chapter": r.chapter, "ledgerCount": book.size(),
			"lastLedger": book.back() if not book.is_empty() else null}
	var sh: Dictionary = data.shared
	return {
		"version": VERSION, "profile": profile, "seq": int(data.seq), "lead": data.lead, "leads": leads,
		"districts": sh.districts, "missions": sh.missions, "flags": (sh.flags as Dictionary).size(),
		"flagsSet": (sh.flags as Dictionary).keys().filter(func(k: Variant) -> bool: return sh.flags[k] == true),
		"checkpoint": sh.checkpoint, "playtimeS": snappedf(float(sh.playtimeS), 0.01),
		"parts": parts.keys(), "lastSave": last_write if not last_write.is_empty() else null,
		"lastLoad": last_load if not last_load.is_empty() else null, "warnings": warnings.size(), "refused": refused,
		"settings": settings.duplicate(true),
	}


func main_path() -> String:
	return dir + profile + ".json"


func auto_path() -> String:
	return dir + profile + ".auto.json"


func settings_path() -> String:
	return dir + profile + ".settings.json"


## Reads <profile>.settings.json into `settings`; false with none (or a damaged one, kept as .bak, one warning).
func load_settings() -> bool:
	settings = {}
	var p := settings_path()
	if not FileAccess.file_exists(p):
		return false
	var j := JSON.new()
	if j.parse(FileAccess.get_file_as_string(p)) != OK or not (j.data is Dictionary):
		_keep_bak(p)
		_warn("the settings file %s is damaged, kept as .bak; the defaults hold" % p.get_file())
		return false
	settings = j.data
	settings.erase("version")
	return true


## Sets one settings part (a JSON object) and writes the settings file at once. False when the write failed.
func set_settings(part: String, value: Dictionary) -> bool:
	settings[part] = value.duplicate(true)
	var out := settings.duplicate(true)
	out["version"] = VERSION
	return _write(settings_path(), out) >= 0


# ---------------------------------------------------------------- files


func _write_kind(path: String, kind: String, reason: String) -> bool:
	_pull_parts()
	data.seq = int(data.seq) + 1
	data.kind = kind
	data.reason = reason
	data.version = VERSION
	data.savedAt = Time.get_datetime_string_from_system(true)
	var bytes := _write(path, data)
	last_write = {"kind": kind, "reason": reason, "ok": bytes >= 0, "seq": int(data.seq), "file": path, "bytes": bytes}
	return bytes >= 0


## Writes JSON atomically (temp file, then rename). Returns the bytes written, or -1 with last_error and a warning.
func _write(path: String, d: Dictionary) -> int:
	DirAccess.make_dir_recursive_absolute(dir)
	var tmp := path + ".tmp"
	var text := JSON.stringify(d, "\t", true, true)
	var f := FileAccess.open(tmp, FileAccess.WRITE)
	if f == null:
		last_error = "cannot write %s (error %d)" % [tmp, FileAccess.get_open_error()]
		_warn(last_error)
		return -1
	f.store_string(text)
	f.flush()
	var err := f.get_error()
	f.close()
	if err != OK:
		DirAccess.remove_absolute(tmp)
		last_error = "writing %s failed (error %d)" % [tmp, err]
		_warn(last_error)
		return -1
	var rerr := DirAccess.rename_absolute(tmp, path)
	if rerr != OK:
		DirAccess.remove_absolute(tmp)
		last_error = "cannot rename %s over %s (error %d)" % [tmp, path, rerr]
		_warn(last_error)
		return -1
	last_error = ""
	return text.to_utf8_buffer().size()


## {state: missing | damaged | ok, why, data}. Parsed with a JSON object, which reports a bad file without an engine
## error line.
static func _read(path: String) -> Dictionary:
	if not FileAccess.file_exists(path):
		return {"state": "missing"}
	var text := FileAccess.get_file_as_string(path)
	if text.strip_edges() == "":
		return {"state": "damaged", "why": "empty"}
	var j := JSON.new()
	if j.parse(text) != OK:
		return {"state": "damaged", "why": "not JSON at line %d: %s" % [j.get_error_line(), j.get_error_message()]}
	if not (j.data is Dictionary):
		return {"state": "damaged", "why": "not a JSON object"}
	var d: Dictionary = j.data
	if not (d.get("version") is float or d.get("version") is int) or not (d.get("leads") is Dictionary):
		return {"state": "damaged", "why": "no version or no leads"}
	return {"state": "ok", "data": d}


func _keep_bak(path: String) -> void:
	var bak := path + ".bak"
	if FileAccess.file_exists(bak):
		DirAccess.remove_absolute(bak)
	DirAccess.rename_absolute(path, bak)


## Lifts an older save to VERSION through `migrations`; null (and last_error) when a step is missing or fails.
func _migrate(d: Dictionary) -> Variant:
	var v := int(d.version)
	while v < VERSION:
		if not migrations.has(v):
			last_error = "no migration from save version %d to %d" % [v, v + 1]
			return null
		var out: Variant = (migrations[v] as Callable).call(d.duplicate(true))
		if not (out is Dictionary):
			last_error = "the migration from save version %d returned no save" % v
			return null
		d = out
		v += 1
		d.version = v
	return d


## Fills keys a save lacks from fresh() and gives numbers their types back (JSON reads every number as a float).
static func _fill(d: Dictionary) -> Dictionary:
	var out := fresh()
	for k: String in d:
		if k == "leads" or k == "shared":
			continue
		out[k] = d[k]
	var leads: Dictionary = d.get("leads", {})
	for l in LEADS:
		var rec: Dictionary = out.leads[l]
		var got: Dictionary = leads.get(l, {})
		for k: String in got:
			if rec.has(k) and rec[k] is Dictionary and got[k] is Dictionary:
				(rec[k] as Dictionary).merge(got[k], true)
			else:
				rec[k] = got[k]
		rec.money = int(rec.money)
		rec.wanted = int(rec.wanted)
		rec.chapter.act = int(rec.chapter.get("act", 1))
		var book: Array = []
		for e: Variant in rec.ledger:
			if e is Dictionary:
				book.append({"d": int(e.get("d", 0)), "why": str(e.get("why", "")), "bal": int(e.get("bal", 0)),
					"t": float(e.get("t", 0.0))})
		rec.ledger = book
	var sh: Dictionary = d.get("shared", {})
	for k: String in sh:
		out.shared[k] = sh[k]
	for m: Variant in (out.shared.missions as Dictionary).values():
		if m is Dictionary:
			m.passes = int(m.get("passes", 0))
	out.version = VERSION
	out.seq = int(out.seq)
	if not (out.parts is Dictionary):
		out.parts = {}
	return out


func _pull_parts() -> void:
	for name: String in parts:
		data.parts[name] = (parts[name][0] as Callable).call()


func _push_parts() -> void:
	for name: String in parts:
		(parts[name][1] as Callable).call((data.parts as Dictionary).get(name))


func _warn(msg: String) -> void:
	warnings.append(msg)
	push_warning("save: " + msg)
