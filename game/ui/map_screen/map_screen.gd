## Autoload MapScreen (P2-1070, GAMEPLAY_TRACK.md GP-7 and section 5.4; HUD.md "Map screen"): the full screen city map.
## M `map_screen` (remappable; the grey test's N map stays as it is) opens and closes it in the streamed city, Esc
## closes it too; it does not open in fly mode (M is fly mode's place list there), over the pause menu or a card.
## While open the sim is held (SimClock.hold, released on close only when this screen made the hold), the HUD hides
## (the root is in the group hud_cover) and the cursor is free.
##   map      the design road map (game/ui/maps/grey_map.png, projection game/ui/grey_map.gd, both read only), north
##            up always, never rotated (TECH.md); zoom in 3 steps (wheel about the cursor, or + and -), pan by drag or
##            the move keys, clamped to the image
##   markers  the player arrow with its heading; mission givers of the current lead (marigold, the lead's letter;
##            the offered talk givers of the autoload Givers, P2-1073); landmarks (white diamonds); the 12 districts open (teal edge) or not open yet
##            (shaded, with a reason line in the list; game/data/map_screen.json and the save's open list, GP-1); the
##            GPS target and route (white for a waypoint, marigold for a mission); while wanted the police search
##            circle (P2-1167, police_view.gd: a red fill and ring)
##   legend   right panel: each row a filter (click shows or hides it, Only shows it alone; Only again shows all),
##            "Route to next mission" (the GPS target to the next giver), the district list with states and reasons
##   clicks   a click on the map sets the player waypoint there (white route on the minimap and road chevrons,
##            game/ui/gps.gd); a click on the waypoint clears it
##   explore  (P2-1102, map_explore.gd) the pause menu's Map entry opens it too; a click on a pin shows its place card
##            (two scripts, the what line, the straight distance, Set route); a right click names a custom marker
##            (5 at most, kept in the save, shown on the minimap and the compass too); Tab steps the filter, Enter sets
##            the route of the card
## Grey on purpose (the look pass is refine work). Draws only: the map data is signed and locked. The logic is
## map_model.gd, the data map_data.gd. Debug: hud('map', ...) in game/debug/mission_routes.gd (docs/GAME_HOOKS.md).
extends CanvasLayer

const Model := preload("res://ui/map_screen/map_model.gd")
const Data := preload("res://ui/map_screen/map_data.gd")
const Words := preload("res://ui/hud/hud_words.gd")
const SpawnPins := preload("res://world/spawn_pins.gd")
const MapDraw := preload("res://ui/map_screen/map_draw.gd")
const Explore := preload("res://ui/map_screen/map_explore.gd")
const Police := preload("res://ui/hud/police_view.gd")
const MapInfo := preload("res://ui/map_screen/map_info.gd")

const PANEL := Color(0.1, 0.11, 0.12, 0.9)
const INK := Color(0.95, 0.95, 0.92)
const DIM := Color(0.72, 0.72, 0.7)
const PANEL_W := 430.0
const PAN_PX_S := 700.0
const DRAG_PX := 4.0

var model := Model.new()
var explore := Explore.new()
## How the map opened last: "key" (M) or "pause" (the pause menu's Map entry).
var opened_from := ""
var _open_frame := -1
var data := Data.new()
var is_open := false
var opens := 0
## Milliseconds and frames from the open key to the first frame drawn with the map, the last open.
var open_ms := -1.0
var open_frames := -1
## Milliseconds of work the open itself took (the view, the giver markers, the panel), the last open.
var open_work_ms := -1.0
var lead := "driver"
## Giver markers of the current lead: [{ids, lead, at: Vector2}].
var givers: Array = []
## The last frame's screen places (info() and the draw read them).
var view := {}
var clicks := 0
var last_click := {}
var _k := 1.0
var _held := false
var _mouse_prev := Input.MOUSE_MODE_VISIBLE
var _tex: Texture2D = null
var _tex_tried := false
var _edges := {}
var _req_usec := 0
var _req_frame := 0
var _drag_from := Vector2.INF
var _dragging := false
var _root: Control
var _map: MapView
var _panel: PanelContainer
var _rows := {}
var _next: Button
var _note: Label
var _dist_box: VBoxContainer
var _keys: Label


## The map area: draws through the screen and turns mouse events into zoom, pan and clicks.
class MapView extends Control:
	var screen: Node

	func _draw() -> void:
		screen.draw_map(self)

	func _gui_input(event: InputEvent) -> void:
		screen.map_input(event)
		accept_event()


func _ready() -> void:
	layer = 105
	process_mode = Node.PROCESS_MODE_ALWAYS
	add_to_group("hud")
	data.load_all()
	for e in data.errors:
		push_warning("map screen: " + e)
	_build()
	explore.build(self, _root)
	for e in explore.errors:
		push_warning("map screen: " + e)
	get_viewport().size_changed.connect(_layout)
	_layout()


## While a marker's name is typed, the keys go to the name field only (map_explore.gd key_while_typing).
func _input(event: InputEvent) -> void:
	if is_open and explore.key_while_typing(event):
		get_viewport().set_input_as_handled()


func _process(delta: float) -> void:
	var world := get_tree().get_first_node_in_group("world_stream")
	if world != null and not _tex_tried:
		_load_texture()
	explore.sync(_save(), get_node_or_null("/root/Hud"))
	var key := _edge("map_screen")
	var esc_edge := _edge("pause_menu")
	var esc := is_open and esc_edge
	for a in ["map_zoom_in", "map_zoom_out", "map_route", "map_filter"]:
		_edge(a)
	# the pause menu's Map entry opened it this frame (its M press is not a close)
	var fresh := _open_frame == Engine.get_process_frames()
	if is_open and not fresh and (key or esc or not _can_stay(world)):
		set_open(false)
	elif not is_open and key and can_open() == "":
		set_open(true)
	if not is_open:
		return
	if _was("map_route"):
		explore.set_route()
	if _was("map_filter"):
		model.cycle_only()
		_refresh_panel()
	if _was("map_zoom_in"):
		model.zoom_at(model.mid(), 1)
	if _was("map_zoom_out"):
		model.zoom_at(model.mid(), -1)
	var pan := Input.get_vector("move_left", "move_right", "move_forward", "move_back") if InputMap.has_action("move_left") else Vector2.ZERO
	if pan != Vector2.ZERO:
		model.pan_by(-pan * PAN_PX_S * _k * minf(delta, 0.1))
	_compute()
	_refresh_panel()
	_map.queue_redraw()


## Why the map cannot open now ("" when it can).
func can_open() -> String:
	var world := get_tree().get_first_node_in_group("world_stream")
	if world == null or _gps() == null:
		return "not in the streamed city"
	if get_tree().get_first_node_in_group("player") == null:
		return "no player"
	if _tex == null:
		return "no map image"
	var fly := get_node_or_null("/root/FlyMode")
	if fly != null and bool(fly.get("on")):
		return "fly mode"
	var pause := get_node_or_null("/root/PauseMenu")
	if pause != null and bool(pause.get("is_open")):
		return "the pause menu is open"
	var cards := get_node_or_null("/root/Cards")
	if cards != null and cards.get("model") != null and bool(cards.model.visible()):
		return "a card is shown"
	return ""


## The pause menu's Map entry (P2-1102): the menu has closed itself; opens the map ("" when it opened, else why not).
func open_from_pause() -> String:
	var why := can_open()
	if why == "":
		set_open(true)
		opened_from = "pause"
		_open_frame = Engine.get_process_frames()
	return why


func _can_stay(world: Node) -> bool:
	return world != null and get_tree().get_first_node_in_group("player") != null


## Opens or closes the map: holds the sim while open (only a hold it made is released) and frees the cursor.
func set_open(on: bool) -> void:
	if on == is_open:
		return
	is_open = on
	var clock := get_node_or_null("/root/SimClock")
	if on:
		opens += 1
		opened_from = "key"
		_req_usec = Time.get_ticks_usec()
		_req_frame = Engine.get_process_frames()
		open_ms = -1.0
		open_frames = -1
		_read_lead()
		model.reset_view()
		_layout()
		_compute()
		_refresh_panel()
		open_work_ms = (Time.get_ticks_usec() - _req_usec) / 1000.0
		RenderingServer.frame_post_draw.connect(_first_draw, CONNECT_ONE_SHOT)
		if clock != null and not bool(clock.paused):
			clock.hold({"at": float(clock.t)})
			_held = true
		if not _verify():
			_mouse_prev = Input.mouse_mode
			Input.mouse_mode = Input.MOUSE_MODE_VISIBLE
	else:
		if _held and clock != null:
			clock.hold({"release": true})
		_held = false
		explore.close()
		_dragging = false
		_drag_from = Vector2.INF
		if not _verify():
			Input.mouse_mode = _mouse_prev
	_root.visible = on
	_map.queue_redraw()
	var ev := get_node_or_null("/root/GameEvents")
	if ev != null:
		ev.emit_event("map:open" if on else "map:close", {"t": float(clock.t) if clock != null else 0.0})


func _first_draw() -> void:
	open_ms = (Time.get_ticks_usec() - _req_usec) / 1000.0
	open_frames = Engine.get_process_frames() - _req_frame


## --- input ---------------------------------------------------------------------------------------------------------

## The rising edge of an action (keys and the debug input alike: a debug press can land after this node's _process,
## so the edge is kept from is_action_pressed, P2-1068).
func _edge(action: String) -> bool:
	var held := InputMap.has_action(action) and Input.is_action_pressed(action)
	var was: bool = _edges.get(action, false)
	_edges[action] = held
	_edges[action + "!"] = held and not was
	return held and not was


func _was(action: String) -> bool:
	return bool(_edges.get(action + "!", false))


## Mouse events on the map area (MapView._gui_input): the wheel zooms about the cursor, a drag pans, a click sets
## or clears the waypoint.
func map_input(event: InputEvent) -> void:
	if not is_open:
		return
	if event is InputEventMouseButton:
		var b := event as InputEventMouseButton
		var at := b.position + _map.position
		if b.pressed and (b.button_index == MOUSE_BUTTON_WHEEL_UP or b.button_index == MOUSE_BUTTON_WHEEL_DOWN):
			model.zoom_at(at, 1 if b.button_index == MOUSE_BUTTON_WHEEL_UP else -1)
		elif b.button_index == MOUSE_BUTTON_LEFT and b.pressed:
			_drag_from = at
			_dragging = false
		elif b.button_index == MOUSE_BUTTON_RIGHT and not b.pressed and model.image_rect().has_point(at):
			explore.begin_entry(data.px_to_world(model.to_image(at)))
		elif b.button_index == MOUSE_BUTTON_LEFT and not b.pressed:
			if not _dragging and _drag_from != Vector2.INF:
				click(at)
			_drag_from = Vector2.INF
			_dragging = false
	elif event is InputEventMouseMotion and _drag_from != Vector2.INF:
		var m := event as InputEventMouseMotion
		var at := m.position + _map.position
		if _dragging or at.distance_to(_drag_from) > DRAG_PX:
			model.pan_by(at - _drag_from)
			_drag_from = at
			_dragging = true
	_compute()
	_map.queue_redraw()


## A click at a screen point of the map: on the waypoint it clears it, elsewhere on the image it sets it there.
func click(at: Vector2) -> void:
	var g := _gps()
	if g == null or not model.image_rect().has_point(at):
		return
	clicks += 1
	if explore.click(at, view, _k, _player_plan()):
		last_click = {"screen": [at.x, at.y], "action": "select", "pin": explore.selected.get("id", "")}
		return
	var wp: Variant = view.get("waypoint")
	var wp_screen: Variant = Vector2(wp.screen[0], wp.screen[1]) if wp is Dictionary and str(wp.kind) == "waypoint" else null
	var act := Model.click_action(at, wp_screen)
	var w := data.px_to_world(model.to_image(at))
	last_click = {"screen": [at.x, at.y], "world": [snappedf(w.x, 0.1), snappedf(w.y, 0.1)], "action": act}
	if act == "clear":
		g.clear()
	else:
		var y := _player_y()
		g.set_target(Vector3(w.x, y, w.y), "waypoint")
	_compute()


## Route to next mission: the GPS target (a mission marker, marigold) at the next giver of the lead.
func route_next() -> Dictionary:
	var nxt := Model.next_giver(givers, lead, _passed())
	var g := _gps()
	if nxt.is_empty() or g == null:
		_note.text = Words.word("map_no_mission")
		return {}
	var at: Vector2 = nxt.at
	g.set_target(Vector3(at.x, _player_y(), at.y), "objective")
	_note.text = ""
	_compute()
	return nxt


## --- the view ------------------------------------------------------------------------------------------------------

## The screen places of everything drawn this frame (and the counts info() reports).
func _compute() -> void:
	var v := {"missions": [], "landmarks": [], "districts": [], "marks": [], "waypoint": null, "route": PackedVector2Array(), "player": null}
	if data.cal.is_empty():
		view = v
		return
	if bool(model.shown.missions):
		for m: Dictionary in givers:
			var s := _scr(m.at)
			v.missions.append({"ids": m.ids, "lead": m.lead, "who": m.get("who", ""), "name": m.get("name", ""), "world": [m.at.x, m.at.y], "screen": [s.x, s.y]})
	if bool(model.shown.landmarks):
		for l: Dictionary in data.landmarks:
			var s := _scr(l.at)
			v.landmarks.append({"id": l.id, "name": l.name, "hero": l.hero, "world": [l.at.x, l.at.y], "screen": [s.x, s.y]})
	if bool(model.shown.districts):
		var open_codes := _open_codes()
		for d: Dictionary in data.districts:
			var s := _scr(Vector2(float(d.label[0]), float(d.label[1])))
			v.districts.append({"code": str(d.code), "open": open_codes.has(str(d.code)), "world": [float(d.label[0]), float(d.label[1])], "screen": [s.x, s.y]})
	if bool(model.shown.markers):
		for mk: Dictionary in explore.marks.list:
			var s := _scr(mk.at)
			v.marks.append({"id": mk.id, "name": mk.name, "world": [mk.at.x, mk.at.y], "screen": [s.x, s.y]})
	var g := _gps()
	if g != null and g.target != Vector3.INF and bool(model.shown.waypoint):
		var t: Vector3 = g.target
		var s := _scr(Vector2(t.x, t.z))
		v.waypoint = {"kind": str(g.kind), "world": [t.x, t.z], "screen": [s.x, s.y]}
		var pts: Variant = (g.route as Dictionary).get("points") if g.route is Dictionary else null
		if pts is PackedVector3Array:
			var line := PackedVector2Array()
			for q: Vector3 in pts:
				line.append(_scr(Vector2(q.x, q.z)))
			v.route = line
	v["search"] = Police.map_search(get_tree(), _scr)
	var p := get_tree().get_first_node_in_group("player") as Node3D
	if p != null:
		var at: Vector3 = p.foot_position() if p.has_method("foot_position") else p.global_position
		var h := float(p.get("heading")) if "heading" in p else atan2(-p.global_transform.basis.z.x, p.global_transform.basis.z.z)
		var s := _scr(Vector2(at.x, at.z))
		v.player = {"world": [at.x, at.z], "screen": [s.x, s.y], "heading": h}
	view = v


func _scr(world: Vector2) -> Vector2:
	return model.to_screen(data.world_to_px(world))


## Draws the map area (MapView._draw): map_draw.gd.
func draw_map(c: Control) -> void:
	MapDraw.draw(c, self)


## --- the panel -----------------------------------------------------------------------------------------------------

func _build() -> void:
	_root = Control.new()
	_root.name = "MapRoot"
	_root.visible = false
	_root.mouse_filter = Control.MOUSE_FILTER_STOP
	_root.add_to_group("hud_cover")
	add_child(_root)
	var shade := ColorRect.new()
	shade.color = Color(0.05, 0.05, 0.06, 0.9)
	shade.mouse_filter = Control.MOUSE_FILTER_IGNORE
	shade.set_anchors_preset(Control.PRESET_FULL_RECT)
	_root.add_child(shade)
	_map = MapView.new()
	_map.screen = self
	_map.clip_contents = true
	_map.mouse_filter = Control.MOUSE_FILTER_STOP
	_root.add_child(_map)
	_panel = PanelContainer.new()
	var sb := StyleBoxFlat.new()
	sb.bg_color = PANEL
	sb.set_corner_radius_all(8)
	sb.set_content_margin_all(16)
	_panel.add_theme_stylebox_override("panel", sb)
	_root.add_child(_panel)
	var box := VBoxContainer.new()
	box.add_theme_constant_override("separation", 6)
	_panel.add_child(box)
	_label(box, "map_title", INK, 30)
	_label(box, "map_legend", DIM, 16)
	for row in Model.ROWS:
		var h := HBoxContainer.new()
		box.add_child(h)
		var t := _button(h, "")
		t.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		t.alignment = HORIZONTAL_ALIGNMENT_LEFT
		t.pressed.connect(func() -> void: _filter(row, false))
		var o := _button(h, Words.word("map_only"))
		o.pressed.connect(func() -> void: _filter(row, true))
		_rows[row] = {"toggle": t, "only": o}
	_next = _button(box, Words.word("map_route_next"))
	_next.pressed.connect(route_next)
	_note = _label(box, "", DIM, 15)
	_label(box, "map_districts", DIM, 16)
	_dist_box = VBoxContainer.new()
	_dist_box.add_theme_constant_override("separation", 1)
	box.add_child(_dist_box)
	_keys = _label(box, "map_keys", DIM, 15)
	_keys.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART


func _filter(row: String, only: bool) -> void:
	if only:
		model.only(row)
	else:
		model.toggle(row)
	_compute()
	_refresh_panel()
	_map.queue_redraw()


func _label(parent: Control, key: String, col: Color, px: float) -> Label:
	var l := Label.new()
	l.text = Words.word(key) if key != "" else ""
	l.add_theme_color_override("font_color", col)
	l.set_meta("px", px)
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	parent.add_child(l)
	return l


func _button(parent: Control, text: String) -> Button:
	var b := Button.new()
	b.text = text
	b.focus_mode = Control.FOCUS_NONE
	b.set_meta("px", 17.0)
	parent.add_child(b)
	return b


## The legend's row texts and the district list from the save.
func _refresh_panel() -> void:
	for row: String in _rows:
		var on := bool(model.shown[row])
		var t: Button = _rows[row].toggle
		t.text = "%s  %s" % ["[x]" if on else "[  ]", Words.word("map_row_" + row)]
		t.modulate = Color.WHITE if on else Color(1, 1, 1, 0.55)
		(_rows[row].only as Button).text = Words.word("map_all") if model.is_only(row) else Words.word("map_only")
	var list := Model.district_list(data.districts, _open_codes())
	while _dist_box.get_child_count() < list.size():
		var l := _label(_dist_box, "", INK, 15)
		l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	for i in list.size():
		var d: Dictionary = list[i]
		var l := _dist_box.get_child(i) as Label
		var name := Words.word(str(d.name))
		l.text = "%s: %s" % [name, Words.word("map_open")] if d.open else "%s: %s" % [name, Words.word(str(d.reason))]
		l.add_theme_color_override("font_color", INK if d.open else DIM)
	_size_labels(_panel)


func _size_labels(n: Node) -> void:
	for c in n.get_children():
		if c is Control and c.has_meta("px"):
			(c as Control).add_theme_font_size_override("font_size", int(float(c.get_meta("px")) * _k))
		_size_labels(c)


func _layout() -> void:
	var size := get_viewport().get_visible_rect().size
	_k = maxf(0.6, size.y / 1080.0)
	_root.position = Vector2.ZERO
	_root.size = size
	var pw := PANEL_W * _k
	var m := 24.0 * _k
	_map.position = Vector2.ZERO
	_map.size = Vector2(size.x - pw - m, size.y)
	_panel.position = Vector2(size.x - pw - m * 0.5, m)
	_panel.size = Vector2(pw, size.y - 2.0 * m)
	_panel.custom_minimum_size = Vector2(pw, 0)
	_size_labels(_panel)
	explore.layout(Rect2(_map.position, _map.size), _k)
	if _tex != null:
		model.layout(_tex.get_size(), Rect2(_map.position, _map.size))
	else:
		model.layout(Vector2(float(data.cal.get("width", 1900)), float(data.cal.get("height", 2040))), Rect2(_map.position, _map.size))


## --- readings ------------------------------------------------------------------------------------------------------

func _load_texture() -> void:
	_tex_tried = true
	var path := str(data.cal.get("image", ""))
	if path != "" and ResourceLoader.exists(path):
		_tex = load(path) as Texture2D
	if _tex == null:
		push_warning("map screen: the map image %s did not load" % path)
		return
	_layout()


func _gps() -> Node:
	var world := get_tree().get_first_node_in_group("world_stream")
	var g: Variant = world.get("gps") if world != null and "gps" in world else null
	return g if g is Node and is_instance_valid(g) else null


func _player_plan() -> Vector2:
	var p := get_tree().get_first_node_in_group("player") as Node3D
	if p == null:
		return Vector2.ZERO
	var at: Vector3 = p.foot_position() if p.has_method("foot_position") else p.global_position
	return Vector2(at.x, at.z)


func _player_y() -> float:
	var p := get_tree().get_first_node_in_group("player") as Node3D
	return p.global_position.y if p != null else 0.0


func _save() -> RefCounted:
	var s := get_node_or_null("/root/SaveGame")
	return s.get("save") if s != null else null


func _open_codes() -> Array:
	var s := _save()
	if s == null or s.data.is_empty():
		return Array(s.SLICE_DISTRICTS) if s != null else []
	return s.data.shared.districts


func _passed() -> Dictionary:
	var s := _save()
	return s.data.shared.missions if s != null and not s.data.is_empty() else {}


## The lead (the Givers autoload's playing lead, else the save's), and the giver markers of that lead resolved through the world frame and the pins.
func _read_lead() -> void:
	var s := _save()
	lead = str(s.data.get("lead", "driver")) if s != null and not s.data.is_empty() else "driver"
	var world := get_tree().get_first_node_in_group("world_stream")
	var frame: RefCounted = world.get("frame") if world != null and "frame" in world else null
	var pins := SpawnPins.load_all()
	var list := []
	# P2-1073: the offered talk givers of the lead (autoload Givers); the mission files only without it
	var gv := get_node_or_null("/root/Givers")
	if gv != null:
		lead = str(gv.lead)
		for m: Dictionary in gv.markers(lead):
			list.append({"id": m.id, "lead": m.lead, "at": m.at, "who": m.get("who", "")})
		givers = _named(Model.group_markers(list))
		return
	for m: Dictionary in data.missions:
		if str(m.lead) != lead:
			continue
		var at: Variant = Data.giver_at(m, frame, pins)
		if at is Vector2:
			list.append({"id": m.id, "lead": m.lead, "at": at, "who": str((m.giver as Dictionary).get("who", "")) if m.giver is Dictionary else ""})
	givers = _named(Model.group_markers(list))


## Each giver marker's mission name word (its first mission's), for the place card.
func _named(list: Array) -> Array:
	for g: Dictionary in list:
		for m: Dictionary in data.missions:
			if str(m.id) == str((g.ids as Array)[0]):
				g["name"] = str(m.get("name", ""))
	return list


func _verify() -> bool:
	var args := get_node_or_null("/root/GameArgs")
	return args != null and bool(args.get("verify"))


## --- the debug hook ------------------------------------------------------------------------------------------------

## hud('map'): map_info.gd.
func info() -> Dictionary:
	return MapInfo.of(self)
