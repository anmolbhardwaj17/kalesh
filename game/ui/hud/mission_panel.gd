## The mission panel of the pause menu (P2-1069, GAMEPLAY_TRACK.md GP-6 and section 5.3): while a mission runs (or
## waits on its fail card) the pause menu shows its name and three entries, picked by their keys (keys and debug input
## alike, on the rising edge): Enter Retry checkpoint, R Restart mission, Backspace Quit mission. Quit pays nothing
## and puts the save's checkpoint back as it was before the start (mission_runner.gd quit). pause_menu.gd adds it to
## its box, calls poll() each frame while open and, on a pick, closes itself and calls choose(). state().pause.mission
## is info().
extends VBoxContainer

const Model := preload("res://ui/hud/cards_model.gd")
const Words := preload("res://ui/hud/hud_words.gd")
const Cards := preload("res://ui/hud/cards.gd")

## [choice, action, word key], in the order shown.
const ENTRIES := [["retry", Model.OK, "card_retry"], ["restart", Model.RESTART, "card_restart"],
	["quit", Model.QUIT, "card_quit_mission"]]
const LIVE: Array[String] = ["starting", "running", "failed", "retrying"]

var _title: Label
var _rows: Array[Label] = []
var _down: Dictionary = {}
var picks := 0
var last_pick := ""


func _init() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_theme_constant_override("separation", 4)
	_title = _label(Color(0.95, 0.95, 0.92))
	for e: Array in ENTRIES:
		_rows.append(_label(Color(0.98, 0.97, 0.92, 0.85)))
	add_child(HSeparator.new())
	visible = false


## True when a mission is live: the panel shows in the pause menu.
static func live(runner: Node) -> bool:
	if runner == null:
		return false
	var core: Object = runner.get("core")
	return core != null and str(core.get("state")) in LIVE


## The entries' words with their keys: ["Enter   Retry checkpoint", ...].
static func entry_texts() -> Array[String]:
	var out: Array[String] = []
	for e: Array in ENTRIES:
		out.append("%s   %s" % [Cards.key_of(str(e[1])), Words.word(str(e[2]))])
	return out


## Shows or hides the panel for the mission now (call when the menu opens).
func refresh() -> void:
	var runner := get_node_or_null("/root/Missions")
	visible = live(runner)
	if not visible:
		return
	var core: Object = runner.get("core")
	_title.text = "%s:  %s" % [Words.word("card_mission"), Words.word(str(core.data.get("name", "")))]
	var texts := entry_texts()
	for i in _rows.size():
		_rows[i].text = texts[i]


## The choice picked this frame by its key, or "" (the key edges are kept every frame).
func poll() -> String:
	var out := ""
	for e: Array in ENTRIES:
		var a := str(e[1])
		var held := InputMap.has_action(a) and Input.is_action_pressed(a)
		var edge := held and not bool(_down.get(a, false))
		_down[a] = held
		if edge and out == "" and visible:
			out = str(e[0])
	return out


## The runner acts on a choice (the menu has closed and given the sim back first).
func choose(choice: String) -> void:
	picks += 1
	last_pick = choice
	visible = false
	var cards := get_node_or_null("/root/Cards")
	if cards != null:
		cards.release()
	var runner := get_node_or_null("/root/Missions")
	if runner != null:
		runner.call(choice)


func set_scale_k(k: float) -> void:
	_title.add_theme_font_size_override("font_size", int(16 * k))
	for r in _rows:
		r.add_theme_font_size_override("font_size", int(14 * k))


func info() -> Dictionary:
	var entries: Array[String] = []
	if visible:
		for r in _rows:
			entries.append(r.text)
	return {"shown": visible, "title": _title.text if visible else "", "entries": entries, "picks": picks, "lastPick": last_pick}


func _label(col: Color) -> Label:
	var l := Label.new()
	l.add_theme_color_override("font_color", col)
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(l)
	return l
