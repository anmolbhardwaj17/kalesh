## Autoload Lines: the line player (P2-1071, GAMEPLAY_TRACK.md GP-8). Plays lines of the sets in
## game/data/lines/<set>.json (lines_model.gd has the queue, the priorities and the timings) on SimClock, so a held or
## slowed sim holds or slows the talk. Each line that starts is the event dialogue:line on GameEvents ({seq, id, set,
## speaker, romanized, en, hi, sec, voice, prio, missing, frame}: frame is the process frame it started in, so the
## subtitle can prove it showed within 1 frame). The subtitle (game/ui/hud/subtitles.gd) shows the current line.
## No audio: voice ids only until the voice files arrive (STORY.md "Terms and second language").
## A line id the set does not have plays its key and logs one warning (push_warning), never an error.
## Callers: the mission runner plays an objective's `say` lines at MISSION priority when the objective starts and stops
## them on a fail, retry, quit or pass; givers (GP-10) and passengers (GP-11) will play talk and barks.
## Debug: hud('say', opts) and hud('subs') (game/debug/mission_routes.gd, docs/GAME_HOOKS.md "HUD").
extends Node

const Model := preload("res://missions/lines_model.gd")
const DIR := "res://data/lines/"

var model := Model.new()
var _sets: Dictionary = {}
var _connected := false
## The process frame and sim time of the last dialogue:line.
var last_frame := -1


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	model.sink = _on_event
	var clock := get_node_or_null("/root/SimClock")
	if clock != null:
		clock.sim_tick.connect(_tick)
		_connected = true


func _exit_tree() -> void:
	var clock := get_node_or_null("/root/SimClock")
	if clock != null and _connected:
		clock.sim_tick.disconnect(_tick)
		_connected = false


func _tick(dt: float) -> void:
	model.step(dt)


## The lines of a set by id ({} when the set is missing or refused; one warning each time it is asked for).
func set_lines(set_id: String) -> Dictionary:
	if _sets.has(set_id):
		return _sets[set_id]
	var lines := {}
	var path := DIR + set_id + ".json"
	if FileAccess.file_exists(path):
		var j := JSON.new()
		if j.parse(FileAccess.get_file_as_string(path)) == OK:
			var errs := Model.validate(j.data)
			if errs.is_empty():
				lines = Model.index(j.data)
			else:
				push_warning("lines: set %s refused: %s" % [set_id, "; ".join(errs)])
		else:
			push_warning("lines: set %s is not JSON (%s)" % [set_id, j.get_error_message()])
	_sets[set_id] = lines
	return lines


## Plays lines of a set in order at a priority (Model.BARK, TALK or MISSION). Returns how many play or wait.
func say(set_id: String, ids: Array, prio: int = Model.TALK) -> int:
	var n := 0
	var lines := set_lines(set_id)
	for id: Variant in ids:
		var l: Variant = lines.get(str(id))
		var line: Dictionary
		if l is Dictionary:
			line = (l as Dictionary).duplicate()
			line["set"] = set_id
		else:
			line = Model.missing_line(set_id, str(id))
			push_warning("lines: no line %s in set %s (shows its key)" % [id, set_id])
		if model.play(line, prio):
			n += 1
	return n


## Stops the talk of a priority and up (a mission's lines on a fail, retry, quit or pass).
func stop(prio_min: int = Model.BARK) -> void:
	model.stop(prio_min)


func _on_event(type: String, d: Dictionary) -> void:
	if type == "dialogue:line":
		last_frame = Engine.get_process_frames()
		d["frame"] = last_frame
	var ev := get_node_or_null("/root/GameEvents")
	if ev != null:
		ev.emit_event(type, d)


func info() -> Dictionary:
	var out := model.info()
	out["frame"] = last_frame
	return out
