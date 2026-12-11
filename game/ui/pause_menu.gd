## Autoload PauseMenu (P2-319): the pause menu with the time of day picker and the controls help, in every build (the
## play copy, `npm run play`, a release build and harness runs alike; nothing here needs --debug).
## Keys (InputMap actions, remappable): Esc or P `pause_menu` opens and closes it; L `time_cycle` steps to the next time
## of day preset (game/core/time_presets.gd: dawn 06:00, morning 09:00, afternoon 14:00, evening 18:30, night 22:00) in
## play or in the menu and shows the new one for a moment at the top of the screen. In the open menu Left and Right or
## 1 to 5 pick a preset, a click on one picks it, Esc or P closes. A pick sets the day clock (autoload DayClock) to the
## hour and pins it there; the style runner relights the scene in place (sky, sun, haze, lamps, lit signs and windows).
## While open the sim is held (SimClock.hold, released on close only when this menu made the hold), frames keep drawing.
## In the group "hud", so the debug hook hud(false) hides it for clean shots. Hook: state().pause (docs/GAME_HOOKS.md);
## scripts drive it with real keys through fly('key').
## P2-1069: while a mission runs it shows the mission panel (game/ui/hud/mission_panel.gd): Enter Retry checkpoint,
## R Restart mission, Backspace Quit mission; a pick closes the menu, then the runner acts. state().pause.mission.
## P2-1102: the Map entry (a click, or M `map_screen` in the open menu) closes the menu and opens the map screen
## (MapScreen.open_from_pause); closing the map goes back to play. state().pause.mapRect.
## P2-1148: the HUD entry (a click, or H in the open menu) shows the HUD page (game/ui/hud/settings_page.gd) in place
## of the menu: Up and Down pick a row, Left and Right change it, a click on a choice picks it; Esc or P goes back to
## the menu. state().pause.page ("main" or "hud"), hudRect and hudPage.
extends CanvasLayer

const Presets := preload("res://core/time_presets.gd")
const MissionPanel := preload("res://ui/hud/mission_panel.gd")
const SettingsPage := preload("res://ui/hud/settings_page.gd")
const Words := preload("res://ui/hud/hud_words.gd")

const BG := Color(0.08, 0.09, 0.1, 0.8)
const INK := Color("#fbf7ea")
const DIM := Color(0.98, 0.97, 0.92, 0.66)
const MARK := Color(0.96, 0.66, 0.22, 1.0)
const NOTE_S := 2.5
const HINT_S := 10.0
## [group title, [[action, what it does], ...]]: the controls help, key names read from the InputMap.
const HELP := [
	["Drive", [["throttle", "throttle"], ["brake", "brake"], ["steer_left", "left"], ["steer_right", "right"],
		["handbrake", "handbrake"], ["camera_view", "camera view"], ["look_back", "look back"]]],
	["On foot", [["move_forward", "forward"], ["move_back", "back"], ["move_left", "left"], ["move_right", "right"],
		["sprint", "run"], ["walk", "walk"], ["crouch", "crouch"], ["jump", "jump"]]],
	["Any time", [["enter_exit", "get in or out"], ["time_cycle", "next time of day"], ["pause_menu", "this menu"],
		["toggle_fps", "FPS counter"], ["fly_toggle", "fly camera"]]],
]

var is_open := false
## Times a preset was picked (menu or L) since boot, and the last one's id.
var picks := 0
var last_pick := ""
var _held := false
var _fly_menu_prev := false
var _map_prev := false
var _note_left := 0.0
var _k := 1.0
var _panel: PanelContainer
var _title: Label
var _row_label: Label
var _buttons: Array[Button] = []
var _row_foot: Label
var _help: Array[Label] = []
var _controls: Label
var _foot: Label
var _note_panel: PanelContainer
var _note: Label
## P2-1069: the mission panel (game/ui/hud/mission_panel.gd), shown while a mission runs.
var _mission: MissionPanel
var _map_button: Button
## P2-1148: the menu's own content, the HUD entry and the HUD page; page is "main" or "hud".
var _main: VBoxContainer
var _hud_button: Button
var _page: SettingsPage
var page := "main"
## Why the Map entry last did not open the map ("" when it did).
var map_refused := ""


## The key names of an action's key events ("W or Up"); joypad events are left out. Pure, unit tested.
static func key_names(events: Array) -> String:
	var out: Array[String] = []
	for e in events:
		if e is InputEventKey:
			var code: int = e.physical_keycode if e.physical_keycode != 0 else e.keycode
			var s := OS.get_keycode_string(code)
			if s != "" and not s in out:
				out.append(s)
	return " or ".join(out)


## The controls help, one line per HELP group: "Drive   W or Up throttle   ...". `keys` maps an action to its key
## names; an action with no keys is left out, and the fly camera only when it is offered (`fly`). Pure, unit tested.
static func help_lines(keys: Dictionary, fly: bool) -> Array[String]:
	var out: Array[String] = []
	for g: Array in HELP:
		var parts: Array[String] = []
		for a: Array in g[1]:
			if a[0] == "fly_toggle" and not fly:
				continue
			var k := str(keys.get(a[0], ""))
			if k != "":
				parts.append("%s %s" % [k, a[1]])
		out.append("%s:   %s" % [g[0], "   ".join(parts)])
	return out


func _ready() -> void:
	layer = 110
	add_to_group("hud")
	process_mode = Node.PROCESS_MODE_ALWAYS
	_panel = _make_panel(BG)
	add_child(_panel)
	var outer := VBoxContainer.new()
	_panel.add_child(outer)
	var box := VBoxContainer.new()
	box.add_theme_constant_override("separation", 8)
	outer.add_child(box)
	_main = box
	_page = SettingsPage.new()
	outer.add_child(_page)
	_title = _label(box, INK, "Paused")
	_mission = MissionPanel.new()
	box.add_child(_mission)
	_map_button = Button.new()
	_map_button.focus_mode = Control.FOCUS_NONE
	_map_button.alignment = HORIZONTAL_ALIGNMENT_LEFT
	_map_button.text = "M   Map"
	_map_button.pressed.connect(open_map)
	box.add_child(_map_button)
	_hud_button = Button.new()
	_hud_button.focus_mode = Control.FOCUS_NONE
	_hud_button.alignment = HORIZONTAL_ALIGNMENT_LEFT
	_hud_button.text = "H   " + Words.word("hud_set_entry")
	_hud_button.pressed.connect(show_page.bind("hud"))
	box.add_child(_hud_button)
	_row_label = _label(box, INK, "Time of day")
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 6)
	box.add_child(row)
	for i in Presets.count():
		var b := Button.new()
		b.focus_mode = Control.FOCUS_NONE
		b.text = "%d  %s" % [i + 1, Presets.label(i)]
		b.pressed.connect(pick.bind(i))
		row.add_child(b)
		_buttons.append(b)
	_row_foot = _label(box, DIM, "Left Right or 1 to 5 pick, or click   L in play: the next one   the clock stays at the picked hour")
	box.add_child(HSeparator.new())
	_controls = _label(box, INK, "Controls")
	var fly := get_node_or_null("/root/FlyMode")
	for line in help_lines(_keys(), fly != null and bool(fly.get("enabled"))):
		var l := _label(box, DIM, line)
		l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		_help.append(l)
	_foot = _label(box, INK, "Esc or P resume")
	_panel.visible = false
	_note_panel = _make_panel(Color(0.08, 0.09, 0.1, 0.72))
	add_child(_note_panel)
	_note = _label(_note_panel, INK, "")
	_note_panel.visible = false
	get_viewport().size_changed.connect(_layout)
	_layout()
	_mark()
	var args := get_node_or_null("/root/GameArgs")
	if args == null or not bool(args.get("verify")):
		_show_note("Esc  menu, time of day and controls      L  next time of day", HINT_S)


func _keys() -> Dictionary:
	var out := {}
	for g: Array in HELP:
		for a: Array in g[1]:
			if InputMap.has_action(a[0]):
				out[a[0]] = key_names(InputMap.action_get_events(a[0]))
	return out


func _process(delta: float) -> void:
	var fly := get_node_or_null("/root/FlyMode")
	var fly_menu: bool = fly != null and fly.get("hud") != null and bool(fly.hud.get("menu_open"))
	# Esc closes fly mode's place list first: the same press must not open this menu
	# P2-1070: Esc closes the open map screen (MapScreen processes after this menu), so the menu leaves that press
	var map := get_node_or_null("/root/MapScreen")
	var map_open: bool = map != null and bool(map.get("is_open"))
	if _just("pause_menu") and not fly_menu and not _fly_menu_prev and not map_open and not _map_prev:
		if is_open and page != "main":
			show_page("main")
		else:
			set_open(not is_open)
	_fly_menu_prev = fly_menu
	_map_prev = map_open
	if is_open and page == "main" and _just("map_screen"):
		open_map()
	var choice := _mission.poll() if page == "main" else ""
	if choice != "" and is_open:
		set_open(false)
		_mission.choose(choice)
	if _just("time_cycle"):
		pick(Presets.cycled(_hour(), 1))
	if _note_left > 0.0:
		_note_left -= delta
		if _note_left <= 0.0:
			_note_panel.visible = false


## Picks in the open menu with real keys: Left and Right step, 1 to 5 pick.
func _input(event: InputEvent) -> void:
	if not is_open or not (event is InputEventKey) or not event.pressed or event.echo:
		return
	var k: int = event.physical_keycode if event.physical_keycode != 0 else event.keycode
	if page == "hud":
		if _page.key(k):
			get_viewport().set_input_as_handled()
		return
	if k == KEY_H:
		show_page("hud")
		get_viewport().set_input_as_handled()
	elif k == KEY_LEFT or k == KEY_RIGHT:
		pick(Presets.cycled(_hour(), -1 if k == KEY_LEFT else 1))
		get_viewport().set_input_as_handled()
	elif k >= KEY_1 and k < KEY_1 + Presets.count():
		pick(k - KEY_1)
		get_viewport().set_input_as_handled()


func _just(action: String) -> bool:
	return InputMap.has_action(action) and Input.is_action_just_pressed(action)


func _hour() -> float:
	var day := get_node_or_null("/root/DayClock")
	return float(day.hour) if day != null else 15.0


## Opens or closes the menu: holds the sim while open (only a hold it made is released) and frees the cursor.
func set_open(on: bool) -> void:
	if on == is_open:
		return
	is_open = on
	_panel.visible = on
	var clock := get_node_or_null("/root/SimClock")
	if on:
		_mission.refresh()
		_mark()
		_layout()
		if clock != null and not bool(clock.paused):
			clock.hold({"at": float(clock.t)})
			_held = true
	else:
		if _held and clock != null:
			clock.hold({"release": true})
		_held = false
		show_page("main")
	if not _verify():
		var fly := get_node_or_null("/root/FlyMode")
		var flying: bool = fly != null and bool(fly.get("on"))
		Input.mouse_mode = Input.MOUSE_MODE_VISIBLE if on or not flying else Input.MOUSE_MODE_CAPTURED
	_event("pause", {"open": on})


## Shows the menu's own content ("main") or the HUD page ("hud") in the open menu.
func show_page(p: String) -> void:
	page = p if p in ["main", "hud"] else "main"
	_main.visible = page == "main"
	_page.visible = page == "hud"
	if page == "hud":
		_page.refresh()
	_layout()


## The Map entry: closes the menu, then the map screen opens (it refuses over the menu).
func open_map() -> void:
	var map := get_node_or_null("/root/MapScreen")
	if map == null or not is_open:
		return
	set_open(false)
	map_refused = str(map.open_from_pause())
	if map_refused != "":
		set_open(true)
		_show_note("Map:  " + map_refused, NOTE_S)


## Sets the day clock to preset i and pins it; the look relights in place (style_runner.gd relight_to_clock).
func pick(i: int) -> void:
	if i < 0 or i >= Presets.count():
		return
	var day := get_node_or_null("/root/DayClock")
	if day == null:
		return
	var p: Dictionary = Presets.PRESETS[i]
	day.set_time({"hour": float(p.hour), "pin": true})
	picks += 1
	last_pick = str(p.id)
	_mark()
	_show_note("Time of day:  %s" % Presets.label(i), NOTE_S)
	_event("time:set", day.state())


func _mark() -> void:
	var cur := Presets.index_of(_hour())
	for i in _buttons.size():
		var on := i == cur
		_buttons[i].add_theme_color_override("font_color", Color(0.1, 0.08, 0.05) if on else INK)
		_buttons[i].add_theme_color_override("font_hover_color", Color(0.1, 0.08, 0.05) if on else MARK)
		var st := StyleBoxFlat.new()
		st.bg_color = MARK if on else Color(1, 1, 1, 0.08)
		st.set_corner_radius_all(6)
		st.content_margin_left = 10
		st.content_margin_right = 10
		st.content_margin_top = 4
		st.content_margin_bottom = 4
		for s in ["normal", "hover", "pressed"]:
			_buttons[i].add_theme_stylebox_override(s, st)
	if _row_label != null:
		_row_label.text = "Time of day   (now %s%s)" % [Presets.clock(_hour()), "" if cur >= 0 else ", between presets"]


func _show_note(text: String, seconds: float) -> void:
	_note.text = text
	_note_left = seconds
	_note_panel.visible = true
	_layout()


func _verify() -> bool:
	var args := get_node_or_null("/root/GameArgs")
	return args != null and bool(args.get("verify"))


func _event(name: String, data: Dictionary) -> void:
	var ev := get_node_or_null("/root/GameEvents")
	if ev != null:
		ev.emit_event(name, data)


## What state().pause reports.
func info() -> Dictionary:
	var cur := Presets.index_of(_hour())
	var help: Array[String] = []
	for l in _help:
		help.append(l.text)
	return {"open": is_open, "held": _held, "preset": Presets.PRESETS[cur].id if cur >= 0 else "", "picks": picks,
		"lastPick": last_pick, "mission": _mission.info(), "mapRect": _rect_of(_map_button) if is_open else null, "mapRefused": map_refused,
		"page": page, "hudRect": _rect_of(_hud_button) if is_open and page == "main" else null, "hudPage": _page.info(), "note": _note.text if _note_panel.visible else "", "help": help,
		"presets": Presets.PRESETS.map(func(p: Dictionary) -> String: return str(p.id))}


static func _rect_of(c: Control) -> Array:
	var r := c.get_global_rect()
	return [snappedf(r.position.x, 0.1), snappedf(r.position.y, 0.1), snappedf(r.size.x, 0.1), snappedf(r.size.y, 0.1)]


func _make_panel(col: Color) -> PanelContainer:
	var p := PanelContainer.new()
	var st := StyleBoxFlat.new()
	st.bg_color = col
	st.set_corner_radius_all(8)
	st.content_margin_left = 18
	st.content_margin_right = 18
	st.content_margin_top = 12
	st.content_margin_bottom = 12
	p.add_theme_stylebox_override("panel", st)
	p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return p


func _label(parent: Node, col: Color, text: String) -> Label:
	var l := Label.new()
	l.add_theme_color_override("font_color", col)
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	l.text = text
	parent.add_child(l)
	return l


## The menu in the middle of the screen, the note at the top centre.
func _layout() -> void:
	if _panel == null:
		return
	var size := get_viewport().get_visible_rect().size
	_k = maxf(0.6, size.y / 720.0)
	_title.add_theme_font_size_override("font_size", int(24 * _k))
	_row_label.add_theme_font_size_override("font_size", int(16 * _k))
	_controls.add_theme_font_size_override("font_size", int(16 * _k))
	_row_foot.add_theme_font_size_override("font_size", int(11 * _k))
	_foot.add_theme_font_size_override("font_size", int(13 * _k))
	_mission.set_scale_k(_k)
	for b in _buttons:
		b.add_theme_font_size_override("font_size", int(14 * _k))
	_map_button.add_theme_font_size_override("font_size", int(16 * _k))
	_hud_button.add_theme_font_size_override("font_size", int(16 * _k))
	_page.set_scale_k(_k)
	for l in _help:
		l.add_theme_font_size_override("font_size", int(13 * _k))
		l.custom_minimum_size = Vector2(minf(820.0 * _k, size.x * 0.86), 0)
	_note.add_theme_font_size_override("font_size", int(15 * _k))
	_panel.reset_size()
	_panel.position = ((size - _panel.size) * 0.5).floor()
	_note_panel.reset_size()
	_note_panel.position = Vector2(floorf((size.x - _note_panel.size.x) * 0.5), 18 * _k)
