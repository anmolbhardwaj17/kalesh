## Autoload Cards: the mission cards (P2-1069, GAMEPLAY_TRACK.md GP-6 and section 5.3), grey on purpose (plain dark
## panels and light text; fonts, colour, stamps and motion are the refine look pass). Driven by the runner's events
## (GameEvents mission:start, mission:done, mission:fail; a retry, restart, skip or quit closes a fail card), the
## logic in cards_model.gd, stepped in real seconds (the sim slows and stops under a pass or fail card).
##   start  the mission name and the lead, lower centre, 2 s, Enter skips. Never covers the HUD.
##   pass   the sim slows to 0.3x over 0.4 s and holds (the freeze frame); MISSION PASSED and the name, then the time
##          against the best, the medal and the money counting up, then the hook line. Enter skips after 1 s; it
##          closes itself after 10 s.
##   fail   the same slow then hold; MISSION FAILED, the reason in words and the choices: Enter Retry checkpoint (the
##          default), R Restart mission, K Skip checkpoint (only after 3 fails at one checkpoint), Backspace Quit.
## A pass or fail card covers the HUD (its root is in the group hud_cover). In the group "hud" (hud(false) hides it).
## The clock: the card sets the time scale and takes a SimClock hold; it gives back only what it took (release()),
## before the runner acts on a choice, so a retry restores the checkpoint on a running physics server.
## state().mission.card is info() (docs/GAME_HOOKS.md "Mission").
extends CanvasLayer

const Model := preload("res://ui/hud/cards_model.gd")
const Words := preload("res://ui/hud/hud_words.gd")

const BG := Color(0.1, 0.11, 0.12, 0.84)
const DIM_BG := Color(0.0, 0.0, 0.0, 0.32)
const INK := Color(0.95, 0.95, 0.92)
const DIM := Color(0.78, 0.78, 0.75)
const ACTIONS: Array[String] = [Model.OK, Model.RESTART, Model.SKIP, Model.QUIT]

var model := Model.new()
var k := 1.0
## The time scale before the card slowed the sim (-1: the card did not touch it).
var _scale0 := -1.0
var _held := false
var _seq := 0
var _usec := 0
var _down: Dictionary = {}
## What the card showed last frame (kind and texts): the labels change only when it does.
var _sig := ""

var _start: PanelContainer
var _start_name: Label
var _start_lead: Label
var _cover: Control
var _dim: ColorRect
var _card: PanelContainer
var _title: Label
var _name: Label
var _lines: Array[Label] = []


func _ready() -> void:
	layer = 100
	process_mode = Node.PROCESS_MODE_ALWAYS
	add_to_group("hud")
	_build()
	var ev := get_node_or_null("/root/GameEvents")
	if ev != null:
		_seq = int(ev.seq)
	_usec = Time.get_ticks_usec()
	get_viewport().size_changed.connect(_layout)
	_layout()


func _process(_delta: float) -> void:
	var now := Time.get_ticks_usec()
	var dt := float(now - _usec) / 1e6
	_usec = now
	_read_events()
	var choice := _keys()
	if choice != "":
		_choose(choice)
	model.step(dt)
	if not model.visible():
		release()
	else:
		_drive_clock()
	_show()


## --- events and keys ----------------------------------------------------------------------------------------------

func _read_events() -> void:
	var ev := get_node_or_null("/root/GameEvents")
	if ev == null:
		return
	for e: Dictionary in ev.since(_seq):
		_seq = int(e.seq)
		var d: Dictionary = e.get("data", {}) if e.get("data") is Dictionary else {}
		match str(e.type):
			"mission:start":
				release()
				model.show_start(Words.word(str(d.get("name", ""))), Words.word("lead_" + str(d.get("lead", ""))))
			"mission:done":
				release()
				model.show_pass(_pass_data(d))
			"mission:fail":
				release()
				model.show_fail({"name": _mission_name(), "reason": str(d.get("reason", "")), "fails": int(d.get("fails", 0)),
					"skip": bool(d.get("skip", false)), "checkpoint": str(d.get("checkpoint", ""))})
			"mission:retry", "mission:skip", "mission:quit":
				if model.kind == "fail":
					model.close()
				release()


## The rising edge of each card key this frame (keys and debug input alike, P2-1068): the choice it makes, or "".
## The open pause menu takes the keys (its mission panel).
func _keys() -> String:
	var pause := get_node_or_null("/root/PauseMenu")
	var paused := pause != null and bool(pause.get("is_open"))
	var out := ""
	for a in ACTIONS:
		var held := InputMap.has_action(a) and Input.is_action_pressed(a)
		var edge := held and not bool(_down.get(a, false))
		_down[a] = held
		if edge and out == "" and not paused and model.visible():
			out = model.press(a)
	return out


## A choice on the card: close it, give the clock back, then the runner acts (as the pause panel does).
func _choose(choice: String) -> void:
	model.close()
	release()
	var runner := get_node_or_null("/root/Missions")
	if runner == null or choice == "close":
		return
	runner.call(choice)


## --- the clock ----------------------------------------------------------------------------------------------------

func _drive_clock() -> void:
	var clock := get_node_or_null("/root/SimClock")
	if clock == null or not model.covers_hud():
		return
	if _scale0 < 0.0:
		_scale0 = float(clock.scale)
	var want := model.scale_now(_scale0)
	if absf(float(clock.scale) - want) > 1e-4:
		clock.set_scale(want)
	if model.wants_hold() and not _held and not bool(clock.paused):
		clock.hold({"at": float(clock.t)})
		_held = true


## Gives back the time scale and the hold this card took (nothing it did not take).
func release() -> void:
	var clock := get_node_or_null("/root/SimClock")
	if clock == null:
		return
	if _scale0 >= 0.0:
		clock.set_scale(_scale0)
		_scale0 = -1.0
	if _held:
		clock.hold({"release": true})
		_held = false


## --- data ---------------------------------------------------------------------------------------------------------

func _runner_core() -> Object:
	var runner := get_node_or_null("/root/Missions")
	return runner.get("core") if runner != null else null


func _mission_name() -> String:
	var core := _runner_core()
	return str(core.data.get("name", "")) if core != null else ""


func _pass_data(d: Dictionary) -> Dictionary:
	var id := str(d.get("id", ""))
	var core := _runner_core()
	var best: Variant = null
	var sg := get_node_or_null("/root/SaveGame")
	if sg != null and sg.get("save") != null:
		var m: Variant = (sg.save.data.shared.missions as Dictionary).get(id)
		if m is Dictionary:
			best = m.get("bestS")
	return {"id": id, "name": _mission_name(), "timeS": d.get("timeS"), "bestS": best, "best": bool(d.get("best", false)),
		"medal": str(d.get("medal", "")), "paid": int(d.get("paid", 0)), "skipped": bool(d.get("skipped", false)),
		"hook": str(core.data.get("hook", "")) if core != null else ""}


## The first key of an action ("Enter"), as the player's InputMap has it.
static func key_of(action: String) -> String:
	if not InputMap.has_action(action):
		return action
	for e in InputMap.action_get_events(action):
		if e is InputEventKey:
			var code: int = e.physical_keycode if e.physical_keycode != 0 else e.keycode
			return OS.get_keycode_string(code)
	return action


## --- view ---------------------------------------------------------------------------------------------------------

func _build() -> void:
	_start = _panel(self)
	var sb := _vbox(_start)
	_start_name = _label(sb, INK, HORIZONTAL_ALIGNMENT_CENTER)
	_start_lead = _label(sb, DIM, HORIZONTAL_ALIGNMENT_CENTER)
	_cover = Control.new()
	_cover.name = "CardCover"
	_cover.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_cover.add_to_group("hud_cover")
	add_child(_cover)
	_dim = ColorRect.new()
	_dim.color = DIM_BG
	_dim.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_cover.add_child(_dim)
	_card = _panel(_cover)
	var cb := _vbox(_card)
	cb.add_theme_constant_override("separation", 6)
	_title = _label(cb, INK, HORIZONTAL_ALIGNMENT_CENTER)
	_name = _label(cb, DIM, HORIZONTAL_ALIGNMENT_CENTER)
	cb.add_child(HSeparator.new())
	for i in 6:
		_lines.append(_label(cb, INK, HORIZONTAL_ALIGNMENT_CENTER))
	_start.visible = false
	_cover.visible = false


func _show() -> void:
	_start.visible = model.kind == "start"
	_cover.visible = model.covers_hud()
	var texts: Array[String] = []
	match model.kind:
		"start":
			_start_name.text = str(model.data.name)
			_start_lead.text = str(model.data.lead)
		"pass":
			var l := model.pass_lines(Callable(Words, "word"))
			_title.text = str(l.title).to_upper()
			_name.text = str(l.name)
			var ph := model.phase()
			if ph == "stats" or ph == "hook":
				texts.append_array([str(l.time), str(l.best), str(l.medal), str(l.money)])
			if ph == "hook" and str(l.hook) != "":
				texts.append(str(l.hook))
			if model.skippable():
				texts.append(Words.word("card_skip_hint"))
		"fail":
			_title.text = Words.word("card_mission_failed").to_upper()
			_name.text = Words.word(str(model.data.name))
			texts.append(Words.word(str(model.data.reason)))
			for c in model.choices():
				texts.append("%s   %s" % [key_of(str(c.action)), Words.word(str(c.word))])
	# relayout only when something on the card changed (a label theme change resorts its container)
	var sig := "%s|%s|%s|%s" % [model.kind, _start_name.text, _title.text, "\n".join(texts)]
	if sig == _sig:
		return
	_sig = sig
	for i in _lines.size():
		_lines[i].visible = i < texts.size()
		_lines[i].text = texts[i] if i < texts.size() else ""
		# the fail reason reads larger than its choices
		_size(_lines[i], 30.0 if (model.kind == "fail" and i == 0) else 24.0)
	_place()


func _layout() -> void:
	var size := get_viewport().get_visible_rect().size
	k = maxf(0.5, size.y / 1080.0)
	_dim.position = Vector2.ZERO
	_dim.size = size
	_cover.size = size
	_size(_start_name, 44.0)
	_size(_start_lead, 22.0)
	_size(_title, 64.0)
	_size(_name, 26.0)
	_sig = ""
	_place()


## The start card in the lower third (under the goal banner, off the centre box), the big card centred.
func _place() -> void:
	var size := get_viewport().get_visible_rect().size
	_start.reset_size()
	_start.position = Vector2(floorf((size.x - _start.size.x) * 0.5), floorf(size.y * 0.77))
	_card.custom_minimum_size = Vector2(720.0 * k, 0)
	_card.reset_size()
	_card.position = ((size - _card.size) * 0.5).floor()


func _size(l: Label, px: float) -> void:
	l.add_theme_font_size_override("font_size", int(round(px * k)))


func _panel(parent: Node) -> PanelContainer:
	var p := PanelContainer.new()
	p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var st := StyleBoxFlat.new()
	st.bg_color = BG
	st.set_corner_radius_all(8)
	st.content_margin_left = 28
	st.content_margin_right = 28
	st.content_margin_top = 16
	st.content_margin_bottom = 18
	p.add_theme_stylebox_override("panel", st)
	parent.add_child(p)
	return p


static func _vbox(parent: Control) -> VBoxContainer:
	var b := VBoxContainer.new()
	b.add_theme_constant_override("separation", 2)
	b.mouse_filter = Control.MOUSE_FILTER_IGNORE
	parent.add_child(b)
	return b


static func _label(parent: Control, colour: Color, align := HORIZONTAL_ALIGNMENT_LEFT) -> Label:
	var l := Label.new()
	l.add_theme_color_override("font_color", colour)
	l.add_theme_color_override("font_shadow_color", Color(0, 0, 0, 0.5))
	l.horizontal_alignment = align
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	parent.add_child(l)
	return l


## The start card's screen rect while it shows, else null (the subtitle keeps off it, P2-1071).
func start_rect() -> Variant:
	return _start.get_global_rect() if _start != null and _start.is_visible_in_tree() else null


## The pass or fail card's screen rect while it covers the HUD, else null (the HUD overlap read, P2-1125).
func cover_rect() -> Variant:
	return _card.get_global_rect() if _card != null and _cover != null and _cover.is_visible_in_tree() else null


## What state().mission.card reports: the model's info plus what is on screen.
func info() -> Dictionary:
	var out := model.info()
	var lines: Array[String] = []
	for l in _lines:
		if l.visible and l.text != "":
			lines.append(l.text)
	out["visible"] = visible and (_start.visible or _cover.visible)
	out["covers"] = _cover.visible
	out["title"] = (_start_name.text if model.kind == "start" else _title.text) if model.visible() else ""
	out["sub"] = (_start_lead.text if model.kind == "start" else _name.text) if model.visible() else ""
	out["lines"] = lines
	out["clock"] = {"scaleBefore": _scale0, "held": _held}
	return out
