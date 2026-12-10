## The control hint stack's logic (P2-1100; harness/design/HUD_GTA6_REFERENCE.md section 3, layer B). Pure: no node.
## The view (hud_hints.gd) feeds it the play mode (foot or vehicle), whether the map screen is open, whether the player
## gave any input this frame, the help key's edge and what blocks the stack (a card, a cutscene, a subtitle line, the
## HUD hidden), and steps it in real seconds (the map screen holds the sim).
##   teach  the first TEACH_TIMES entries of a mode (the counts live in the save) show its hints for TEACH_S; the mode
##          the game starts in also teaches while its count is under TEACH_TIMES, but is no entry (a new game starts in
##          the auto: the next three times the player gets in still teach)
##   idle   after that, IDLE_S with no input in that mode shows them until the next input
##   help   the help key (hud_help, F1) shows them for HELP_S; again hides them
##   block  nothing shows while a card, a cutscene or a subtitle line is up
## Settings (game/data/hud.json): the bottom right prompts Off, Dynamic, On (groups.hints.mode); the vehicle prompt
## Off, Dynamic, On rules the stack in a vehicle (the bottom right setting Off still turns it off); in-world prompts
## Off, On (the object prompt and the usable dots); prompt visibility 1 to 10 scales the opacity (never the size) of
## the hints, the object prompt and the dots. The hint lines come from game/data/hud_hints.json: per mode a list of
## {action (an InputMap action) | mouse (left, drag, wheel), key (a ui.csv key hint_<mode>_<name>)}, at most MAX_PLAY
## lines on foot and in a vehicle and MAX_MAP on the map screen. All values are ours.
extends RefCounted

const MODES: Array[String] = ["foot", "vehicle", "map"]
const SETTINGS: Array[String] = ["off", "dynamic", "on"]
const MOUSE: Array[String] = ["left", "drag", "wheel"]
const TEACH_TIMES := 3
const TEACH_S := 6.0
const IDLE_S := 10.0
const HELP_S := 6.0
const MAX_PLAY := 3
const MAX_MAP := 4

var teach_times := TEACH_TIMES
var teach_s := TEACH_S
var idle_s := IDLE_S
var help_s := HELP_S
## Settings.
var bottom_right := "dynamic"
var vehicle := "dynamic"
var in_world := true
var visibility := 10
## The hint lines per mode: [{action, mouse, key}].
var lines: Dictionary = {"foot": [], "vehicle": [], "map": []}
## Entries per mode (mirrors the save; the view reads and writes it there).
var seen: Dictionary = {"foot": 0, "vehicle": 0, "map": 0}
## The play mode (foot or vehicle, "" before the first) and whether the map screen is open.
var play := ""
var map_open := false
var teach_left: Dictionary = {"foot": 0.0, "vehicle": 0.0, "map": 0.0}
var help_left := 0.0
var idle_t := 0.0
## Why the stack shows now: teach, idle, help, on, or "" (none); blocked: why it may not ("" when free).
var reason := ""
var blocked := ""
## Entries counted since the start, and the entries that taught (for the debug read).
var entries := 0
var taught := 0


## The mode the stack is for now: map while the map screen is open, else the play mode.
func mode() -> String:
	return "map" if map_open else play


## Reads hud.json: groups.hints.mode, prompts {inWorld, visibility, vehicle}, hints {teachTimes, teachS, idleS, helpS}.
## Answers the errors (validate_config); a bad value keeps the default.
func load_config(cfg: Dictionary) -> Array[String]:
	var errs := validate_config(cfg)
	var gs: Dictionary = cfg.get("groups", {}) if cfg.get("groups") is Dictionary else {}
	var gh: Dictionary = gs.get("hints", {}) if gs.get("hints") is Dictionary else {}
	set_bottom_right(str(gh.get("mode", "dynamic")))
	var pr: Dictionary = cfg.get("prompts", {}) if cfg.get("prompts") is Dictionary else {}
	set_in_world(str(pr.get("inWorld", "on")))
	var v: Variant = pr.get("visibility", 10)
	if v is float or v is int:
		set_visibility(int(v))
	set_vehicle(str(pr.get("vehicle", "dynamic")))
	var hs: Dictionary = cfg.get("hints", {}) if cfg.get("hints") is Dictionary else {}
	teach_times = int(_pos(hs, "teachTimes", TEACH_TIMES))
	teach_s = _pos(hs, "teachS", TEACH_S)
	idle_s = _pos(hs, "idleS", IDLE_S)
	help_s = _pos(hs, "helpS", HELP_S)
	return errs


static func _pos(d: Dictionary, key: String, def: float) -> float:
	var v: Variant = d.get(key)
	return float(v) if (v is float or v is int) and float(v) > 0.0 else def


## The errors of hud.json's prompt and hint settings (empty when good).
static func validate_config(cfg: Dictionary) -> Array[String]:
	var errs: Array[String] = []
	var pr: Variant = cfg.get("prompts", {})
	if not (pr is Dictionary):
		errs.append("prompts must be an object")
	else:
		if (pr as Dictionary).has("inWorld") and not str(pr.inWorld) in ["off", "on"]:
			errs.append("prompts.inWorld must be off or on (got %s)" % pr.inWorld)
		if (pr as Dictionary).has("vehicle") and not str(pr.vehicle) in SETTINGS:
			errs.append("prompts.vehicle must be off, dynamic or on (got %s)" % pr.vehicle)
		if (pr as Dictionary).has("visibility"):
			var v: Variant = pr.visibility
			if not (v is float or v is int) or float(v) != floorf(float(v)) or float(v) < 1.0 or float(v) > 10.0:
				errs.append("prompts.visibility must be a whole number 1 to 10 (got %s)" % v)
	var hs: Variant = cfg.get("hints", {})
	if not (hs is Dictionary):
		errs.append("hints must be an object")
	else:
		for k: String in ["teachTimes", "teachS", "idleS", "helpS"]:
			if (hs as Dictionary).has(k):
				var v: Variant = hs[k]
				if not (v is float or v is int) or float(v) <= 0.0:
					errs.append("hints.%s must be a number above 0" % k)
	return errs


## The errors of a hud_hints.json (empty when good). `actions`: the InputMap's actions (the view passes them; a test
## may pass its own); `words`: the ui.csv keys ({} skips the word check).
static func validate_lines(d: Dictionary, actions: Array, words: Dictionary) -> Array[String]:
	var errs: Array[String] = []
	var ms: Variant = d.get("modes")
	if not (ms is Dictionary):
		return ["modes must be an object {foot, vehicle, map}"]
	for m: String in MODES:
		if not (ms as Dictionary).has(m) or not (ms[m] is Array):
			errs.append("modes.%s must be a list" % m)
			continue
		var list: Array = ms[m]
		var cap := MAX_MAP if m == "map" else MAX_PLAY
		if list.is_empty() or list.size() > cap:
			errs.append("modes.%s has %d lines (1 to %d)" % [m, list.size(), cap])
		for i in list.size():
			var e: Variant = list[i]
			if not (e is Dictionary):
				errs.append("modes.%s[%d] must be an object" % [m, i])
				continue
			var has_a := (e as Dictionary).has("action")
			var has_m := (e as Dictionary).has("mouse")
			if has_a == has_m:
				errs.append("modes.%s[%d] needs one of action or mouse" % [m, i])
			elif has_a and not actions.has(StringName(str(e.action))) and not actions.has(str(e.action)):
				errs.append("modes.%s[%d].action %s is not an input action" % [m, i, e.action])
			elif has_m and not str(e.mouse) in MOUSE:
				errs.append("modes.%s[%d].mouse must be left, drag or wheel (got %s)" % [m, i, e.mouse])
			var key := str(e.get("key", ""))
			if not key.begins_with("hint_%s_" % m):
				errs.append("modes.%s[%d].key must start with hint_%s_ (got %s)" % [m, i, m, key])
			elif not words.is_empty() and not words.has(key):
				errs.append("modes.%s[%d].key %s has no word in ui.csv" % [m, i, key])
			elif not words.is_empty():
				var n := key.trim_prefix("hint_%s_" % m)
				var w := str(words[key]).strip_edges().split(" ", false).size()
				if w < 1 or w > 3:
					errs.append("modes.%s[%d] %s is %d words (1 to 3)" % [m, i, n, w])
	return errs


## Takes the lines of a hud_hints.json (already checked); a missing mode keeps none.
func load_lines(d: Dictionary) -> void:
	var ms: Dictionary = d.get("modes", {}) if d.get("modes") is Dictionary else {}
	for m: String in MODES:
		var out: Array = []
		var cap := MAX_MAP if m == "map" else MAX_PLAY
		for e: Variant in (ms.get(m, []) as Array if ms.get(m) is Array else []):
			if e is Dictionary and out.size() < cap:
				out.append(e)
		lines[m] = out


func set_bottom_right(v: String) -> bool:
	if not v in SETTINGS:
		return false
	bottom_right = v
	return true


func set_vehicle(v: String) -> bool:
	if not v in SETTINGS:
		return false
	vehicle = v
	return true


func set_in_world(v: String) -> bool:
	if not v in ["off", "on"]:
		return false
	in_world = v == "on"
	return true


func set_visibility(v: int) -> bool:
	if v < 1 or v > 10:
		return false
	visibility = v
	return true


## The opacity the prompt visibility gives (1 to 10 is 0.1 to 1.0).
func opacity() -> float:
	return clampf(float(visibility) / 10.0, 0.1, 1.0)


## The setting that rules a mode: in a vehicle the vehicle prompt (unless the bottom right prompts are off).
func setting_of(m: String) -> String:
	if bottom_right == "off":
		return "off"
	return vehicle if m == "vehicle" else bottom_right


## One step of `dt` real seconds. play_mode: foot or vehicle ("" with no player: no change); map: the map screen is
## open; active: the player gave input this frame; help: the help key's rising edge; block: why nothing may show
## ("" when free). Answers the modes entered this step (each counted once in `seen`).
func step(dt: float, play_mode: String, map: bool, active: bool, help: bool, block: String) -> Array[String]:
	var entered: Array[String] = []
	if play_mode in ["foot", "vehicle"] and play_mode != play:
		if play == "" and int(seen.get(play_mode, 0)) < teach_times:
			teach_left[play_mode] = teach_s
		elif play != "":
			entered.append(play_mode)
		play = play_mode
	if map and not map_open:
		entered.append("map")
	if not map and map_open:
		teach_left["map"] = 0.0
	if map != map_open or not entered.is_empty():
		idle_t = 0.0
		help_left = 0.0
	map_open = map
	for m in entered:
		seen[m] = int(seen.get(m, 0)) + 1
		entries += 1
		if int(seen[m]) <= teach_times:
			teach_left[m] = teach_s
			taught += 1
	for m: String in teach_left:
		teach_left[m] = maxf(0.0, float(teach_left[m]) - dt)
	help_left = maxf(0.0, help_left - dt)
	if help:
		help_left = 0.0 if reason == "help" else help_s
		idle_t = 0.0
	elif active:
		idle_t = 0.0
	else:
		idle_t += dt
	blocked = block
	reason = _reason()
	return entered


func _reason() -> String:
	var m := mode()
	if m == "" or (lines.get(m, []) as Array).is_empty():
		return ""
	var s := setting_of(m)
	if s == "off" or blocked != "":
		return ""
	if s == "on":
		return "on"
	if help_left > 0.0:
		return "help"
	if float(teach_left.get(m, 0.0)) > 0.0:
		return "teach"
	if idle_t >= idle_s:
		return "idle"
	return ""


## True while the stack should show.
func showing() -> bool:
	return reason != ""


## The lines the stack shows now (none when it does not show).
func shown_lines() -> Array:
	return (lines.get(mode(), []) as Array) if showing() else []


func info() -> Dictionary:
	return {"mode": mode(), "play": play, "map": map_open, "reason": reason, "blocked": blocked, "lines": shown_lines().size(),
		"setting": setting_of(mode()) if mode() != "" else bottom_right, "seen": seen.duplicate(), "entries": entries, "taught": taught,
		"teachLeftS": snappedf(float(teach_left.get(mode(), 0.0)), 0.01), "helpLeftS": snappedf(help_left, 0.01),
		"idleS": snappedf(idle_t, 0.01), "opacity": snappedf(opacity(), 0.001),
		"settings": {"bottomRight": bottom_right, "vehicle": vehicle, "inWorld": "on" if in_world else "off", "visibility": visibility},
		"timings": {"teachTimes": teach_times, "teachS": teach_s, "idleS": idle_s, "helpS": help_s}}
