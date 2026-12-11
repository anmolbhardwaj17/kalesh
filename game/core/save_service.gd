## Autoload SaveGame (P2-1064): the save core (game/core/save.gd) fed from the play scene. It does nothing until a
## scene has a player (group "player"): then it loads the profile once (or starts a new game), counts the playtime on
## the sim clock, and autosaves the playing lead's place, vehicle and health:
##   - when the player gets out of a vehicle ("vehicle_exit", the player:mode event of game/characters/player_mode.gd),
##   - every AUTOSAVE_EVERY_S of play ("timer"),
##   - when the window closes ("quit"),
##   - when a system calls autosave(reason) (missions, after a pass or at a switch).
## Autosaves come at most one per MIN_GAP_S of sim. Each write shows the grey "Saved" note (game/ui/hud/save_note.gd)
## and is a GameEvents event "save:written" {kind, reason, ok, seq}.
## Harness runs (--debug or --verify) keep their saves in user://saves_harness/<pid>/, deleted when the run ends, so a
## verify run never touches the player's own save in user://saves/.
## Quit and continue in the harness (P2-1141): the debug quit({window: true, keepSave: true}) closes the game the way the
## window close does (the "quit" autosave) and keeps the run's folder; the next run started with --save-continue=<slot>
## uses that folder, so its play scene loads the profile (Continue). The last run deletes the folder as before.
## state().progress (docs/GAME_HOOKS.md "Save and progress") is to_progress().
extends Node

const Save := preload("res://core/save.gd")
const SaveNote := preload("res://ui/hud/save_note.gd")

const AUTOSAVE_EVERY_S := 300.0
const MIN_GAP_S := 5.0
const PLAYER_DIR := "user://saves/"
const HARNESS_DIR := "user://saves_harness/"

var save: Save = null
## True once the profile was loaded (or a new game started) for a play scene.
var started := false
var harness := false
## True after the harness asked to keep this run's save folder for the next run (P2-1141).
var keep_on_exit := false

var _since_auto := 0.0
var _last_auto_t := -1e9
var _ev_seq := 0
var _note: CanvasLayer = null
var _connected := false


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	var args := get_node_or_null("/root/GameArgs")
	harness = args != null and (bool(args.debug) or bool(args.verify))
	var folder := PLAYER_DIR
	if harness:
		var kept := continue_arg(OS.get_cmdline_user_args())
		folder = HARNESS_DIR + (kept if kept != "" else "%d" % OS.get_process_id()) + "/"
	save = Save.new(folder, "default")
	# P2-1148: the player settings (the HUD page) hold from boot, before any play scene loads the save
	save.load_settings()
	var clock := get_node_or_null("/root/SimClock")
	if clock != null:
		clock.sim_tick.connect(_tick)
		_connected = true


func _exit_tree() -> void:
	var clock := get_node_or_null("/root/SimClock")
	if clock != null and _connected:
		clock.sim_tick.disconnect(_tick)
		_connected = false
	if harness and save != null and not keep_on_exit:
		_remove_tree(save.dir)


func _notification(what: int) -> void:
	if what == NOTIFICATION_WM_CLOSE_REQUEST and started:
		autosave("quit")


## The --save-fixture=<name> arg (P2-1077), "" when none.
static func fixture_arg(args: PackedStringArray) -> String:
	for a in args:
		if a.begins_with("--save-fixture="):
			return a.substr("--save-fixture=".length())
	return ""


## The --save-continue=<slot> arg (P2-1141): the folder name under user://saves_harness/ of an earlier run's kept saves;
## "" when none or not a plain name (letters, digits, _ and -, at most 40).
static func continue_arg(args: PackedStringArray) -> String:
	for a in args:
		if a.begins_with("--save-continue="):
			var v := a.substr("--save-continue=".length())
			var ok := v.length() > 0 and v.length() <= 40
			for c in v:
				if not (c in "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-"):
					ok = false
			return v if ok else ""
	return ""


## The folder name of this run's saves under the harness folder ("" for the player's own saves).
func slot() -> String:
	if not harness or save == null:
		return ""
	return save.dir.trim_suffix("/").get_file()


## The calls of the save core, for systems in the scene.
func autosave(reason: String) -> bool:
	if not started:
		return false
	_capture()
	var ok := save.autosave(reason)
	_after_write()
	return ok


func save_now() -> bool:
	if not started:
		return false
	_capture()
	var ok := save.save()
	_after_write()
	return ok


func state_of(lead: String) -> Dictionary:
	return save.state_of(lead)


func ledger(lead: String, delta: int, reason: String) -> bool:
	return save.ledger(lead, delta, reason)


func register(name: String, getter: Callable, setter: Callable) -> void:
	save.register(name, getter, setter)


func to_progress() -> Dictionary:
	var p := save.to_progress()
	p["started"] = started
	p["harness"] = harness
	p["note"] = _note.info() if _note != null else null
	return p


# ---------------------------------------------------------------- scene


func _tick(dt: float) -> void:
	# a play scene only: the headless test runner (-s) has no current scene, and its players must never save
	if get_tree().current_scene == null:
		return
	var player := get_tree().get_first_node_in_group("player") as Node3D
	if player == null:
		return
	if not started:
		_start()
	save.add_playtime(dt)
	_since_auto += dt
	_watch_events()
	if _since_auto >= AUTOSAVE_EVERY_S:
		_auto_gap("timer")


func _start() -> void:
	started = true
	if not save.load():
		save.new_game()
		# P2-1077: a harness run may start from a saved story point (save.gd apply_fixture), never the player's game
		var fx := fixture_arg(OS.get_cmdline_user_args())
		if harness and fx != "" and save.apply_fixture(fx):
			save.save()
	var ev := get_node_or_null("/root/GameEvents")
	_ev_seq = ev.seq if ev != null else 0
	_since_auto = 0.0


## Autosaves when the player got out of a vehicle (and the gap since the last autosave allows).
func _watch_events() -> void:
	var ev := get_node_or_null("/root/GameEvents")
	if ev == null or ev.seq == _ev_seq:
		return
	for e: Dictionary in ev.since(_ev_seq):
		if e.type != "player:mode" or not (e.get("data") is Dictionary):
			continue
		var d: Dictionary = e.data
		if bool(d.get("ok", false)) and str(d.get("mode", "")) == "foot" and str(d.get("from", "")) == "vehicle":
			_auto_gap("vehicle_exit")
	_ev_seq = ev.seq


func _auto_gap(reason: String) -> void:
	var t := _sim_t()
	if t - _last_auto_t < MIN_GAP_S:
		return
	autosave(reason)


## The playing lead's place, vehicle and health from the scene, into the save.
func _capture() -> void:
	var pm := get_tree().get_first_node_in_group("player_mode")
	var who: Node = pm.get("character") if pm != null else null
	var look := ""
	if who != null and "look" in who:
		look = str(who.look)
	var lead := Save.lead_id(look)
	if lead == "":
		lead = str(save.data.lead)
	save.set_lead(lead)
	var p := get_tree().get_first_node_in_group("player") as Node3D
	if p == null:
		return
	var pos := p.global_position
	if p.has_method("foot_position"):
		pos = p.foot_position()
	var fields := {"place": _place(pos.x, pos.y, pos.z, float(p.get("heading")) if "heading" in p else 0.0)}
	var v: Node = pm.get("vehicle") if pm != null else null
	if v == null and p.has_method("foot_position"):
		v = p
	if v != null and "tune" in v and v.tune != null:
		fields["vehicle"] = {"id": str(v.tune.id), "health": float(v.get("health")) if "health" in v else Save.VEHICLE_HEALTH}
	save.apply_lead(lead, fields)


## A world point as the frame block's metres (TECH.md "World layout": world = block metres + offset), so a recentre
## of the world moves the save once. The block whose offset is nearest; "" with no world frame (the course scene).
func _place(x: float, y: float, z: float, heading_rad: float) -> Dictionary:
	var block := ""
	var ox := 0.0
	var oz := 0.0
	var world := get_tree().get_first_node_in_group("world_stream")
	var frame: RefCounted = world.get("frame") if world != null else null
	if frame != null:
		var best := INF
		for b: String in frame.offsets:
			var o: Array = frame.offsets[b]
			var dd := Vector2(x - float(o[0]), z - float(o[1])).length_squared()
			if dd < best:
				best = dd
				block = b
				ox = float(o[0])
				oz = float(o[1])
	var deg := fposmod(snappedf(rad_to_deg(heading_rad), 0.01), 360.0)
	return {"block": block, "x": snappedf(x - ox, 0.001), "y": snappedf(y, 0.001), "z": snappedf(z - oz, 0.001),
		"heading": deg, "pin": ""}


func _after_write() -> void:
	var w: Dictionary = save.last_write
	if bool(w.get("ok", false)) and str(w.get("kind", "")) == "autosave":
		_last_auto_t = _sim_t()
		_since_auto = 0.0
	var ev := get_node_or_null("/root/GameEvents")
	if ev != null:
		ev.emit_event("save:written", {"kind": w.get("kind", ""), "reason": w.get("reason", ""), "ok": w.get("ok", false),
			"seq": w.get("seq", 0)})
	if bool(w.get("ok", false)):
		if _note == null:
			_note = SaveNote.new()
			_note.name = "SaveNote"
			add_child(_note)
		_note.show_saved(str(w.kind), str(w.reason))


func _sim_t() -> float:
	var clock := get_node_or_null("/root/SimClock")
	return float(clock.t) if clock != null else 0.0


static func _remove_tree(dir: String) -> void:
	if not DirAccess.dir_exists_absolute(dir):
		return
	for f in DirAccess.get_files_at(dir):
		DirAccess.remove_absolute(dir + f)
	DirAccess.remove_absolute(dir)
