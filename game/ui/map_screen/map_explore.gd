## The map screen's exploring layer (P2-1102; HUD_GTA6_REFERENCE.md section 5 decisions 5 and 6, GAMEPLAY_TRACK.md
## 5.4). Owned by map_screen.gd, which hands it clicks and draws its pins; the logic is map_marks.gd (pure).
##   card     a click on a pin (a custom marker, a giver, a landmark or a district label) shows the place card top left
##            of the map: the name in Devanagari and in English, the what line (game/data/map_places.json), the straight
##            distance from the player, Set route (also the map_route key) and, on a custom marker, Remove
##   markers  a right click on the map opens a name field at that point (up to 20 characters, Enter places, Escape
##            cancels); at most 5, the 6th is refused with the marker_full words. Shown on the map (a teal flag with
##            its name), the minimap and the compass (their `custom` hooks), and kept in the profile save
##            (save.gd markers() and set_markers()); a load brings them back
##   typing   while the name field is open the keyboard keys are off every game action (put back when it closes), so
##            typing "Lal" never steps the time of day, pans the map or closes it; the hint stack steps aside
## Grey on purpose: the look pass is refine work.
extends RefCounted

const Marks := preload("res://ui/map_screen/map_marks.gd")
const Words := preload("res://ui/hud/hud_words.gd")
const PLACES := "res://data/map_places.json"
## The custom marker colour (ours, grey stage: teal is free on the HUD; decisions.md 2026-12-10).
const COLOUR := Color("#3fd0c0")
const PANEL := Color(0.1, 0.11, 0.12, 0.94)
const INK := Color(0.95, 0.95, 0.92)
const DIM := Color(0.72, 0.72, 0.7)
const CARD_W := 400.0

var marks := Marks.new()
var cards := {}
var errors: Array[String] = []
## The selected pin {kind, id, at: Vector2, ...} ({} for none) and its card {kind, id, name_en, name_hi, what, sub,
## distM}.
var selected := {}
var card := {}
## The world point a marker is being named for (Vector2.INF when no name field is open).
var entry_at := Vector2.INF
## The last message shown on the card (a word's text).
var note := ""
var placed := 0
var refused := 0
var routes := 0
var _sig := "?"
var _rev := 0
var _pushed := -1
var _s: Node
var _k := 1.0
var panel: PanelContainer
var _hi: Label
var _en: Label
var _what: Label
var _sub: Label
var _dist: Label
var _note: Label
var _route: Button
var _remove: Button
var edit: LineEdit
var _place: Button


func build(screen: Node, root: Control) -> void:
	_s = screen
	var d: Variant = JSON.parse_string(FileAccess.get_file_as_string(PLACES)) if FileAccess.file_exists(PLACES) else null
	cards = Marks.cards_by_id(d)
	errors = Marks.validate_places(d, [], [])
	panel = PanelContainer.new()
	panel.name = "PlaceCard"
	var sb := StyleBoxFlat.new()
	sb.bg_color = PANEL
	sb.border_color = Color(0.96, 0.94, 0.9, 0.3)
	sb.set_border_width_all(1)
	sb.set_corner_radius_all(10)
	sb.set_content_margin_all(14)
	panel.add_theme_stylebox_override("panel", sb)
	panel.mouse_filter = Control.MOUSE_FILTER_STOP
	panel.visible = false
	root.add_child(panel)
	var box := VBoxContainer.new()
	box.add_theme_constant_override("separation", 4)
	panel.add_child(box)
	_hi = _label(box, INK, 26.0)
	_en = _label(box, INK, 22.0)
	_what = _label(box, DIM, 17.0)
	_what.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_sub = _label(box, DIM, 16.0)
	_dist = _label(box, INK, 19.0)
	edit = LineEdit.new()
	edit.max_length = Marks.NAME_MAX
	edit.placeholder_text = Words.word("marker_name_hint")
	edit.set_meta("px", 19.0)
	edit.visible = false
	edit.text_submitted.connect(func(_t: String) -> void: place())
	box.add_child(edit)
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 8)
	box.add_child(row)
	_route = _button(row, Words.word("card_set_route"))
	_route.pressed.connect(set_route)
	_remove = _button(row, Words.word("marker_remove"))
	_remove.pressed.connect(remove_selected)
	_place = _button(row, Words.word("marker_place"))
	_place.pressed.connect(place)
	_note = _label(box, DIM, 16.0)


func _label(parent: Control, col: Color, px: float) -> Label:
	var l := Label.new()
	l.add_theme_color_override("font_color", col)
	l.set_meta("px", px)
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	parent.add_child(l)
	return l


func _button(parent: Control, text: String) -> Button:
	var b := Button.new()
	b.text = text
	b.focus_mode = Control.FOCUS_NONE
	b.set_meta("px", 18.0)
	parent.add_child(b)
	return b


## Places the card top left of the map area at the screen scale k.
func layout(area: Rect2, k: float) -> void:
	_k = k
	for n: Control in [_hi, _en, _what, _sub, _dist, _note, _route, _remove, _place, edit]:
		n.add_theme_font_size_override("font_size", int(float(n.get_meta("px")) * k))
	panel.custom_minimum_size = Vector2(CARD_W * k, 0)
	_what.custom_minimum_size = Vector2((CARD_W - 28.0) * k, 0)
	panel.position = area.position + Vector2(24, 24) * k
	panel.reset_size()


## --- the save and the HUD ------------------------------------------------------------------------------------------

## Once a frame: reads the markers back when the save's list changed (a load), and hands them to the compass and the
## minimap when they changed.
func sync(save: RefCounted, hud: Node) -> void:
	if save != null and not save.data.is_empty() and save.has_method("markers"):
		var list: Array = save.markers()
		var sig := str(list)
		if sig != _sig:
			_sig = sig
			for e in marks.from_save(list):
				push_warning("map screen: " + e)
			_rev += 1
			if not selected.is_empty() and str(selected.kind) == "custom" and marks.find(str(selected.id)).is_empty():
				close()
	if hud != null and _pushed != _rev:
		_pushed = _rev
		var c := marks.custom(COLOUR)
		if hud.get("compass") != null:
			hud.compass.custom = c
		if hud.get("minimap") != null:
			hud.minimap.custom = c


func _store(save: RefCounted) -> void:
	_rev += 1
	if save != null and not save.data.is_empty() and save.has_method("set_markers"):
		save.set_markers(marks.to_save())
		_sig = str(save.markers())


## --- the pins and the card -----------------------------------------------------------------------------------------

## The pins a click can select, from the view map_screen.gd computed: custom markers first (their flag), then the
## givers (their pin head), the landmarks and the district labels. [{kind, id, screen, at, ...}]
func pins(view: Dictionary, k: float) -> Array:
	var out := []
	for m: Dictionary in view.get("marks", []):
		out.append({"kind": "custom", "id": m.id, "name": m.name, "screen": Vector2(m.screen[0], m.screen[1] - 12.0 * k), "at": Vector2(m.world[0], m.world[1])})
	for m: Dictionary in view.get("missions", []):
		out.append({"kind": "giver", "id": str((m.ids as Array)[0]), "who": str(m.get("who", "")), "mission": str(m.get("name", "")),
			"screen": Vector2(m.screen[0], m.screen[1] - 30.0 * k), "at": Vector2(m.world[0], m.world[1])})
	for l: Dictionary in view.get("landmarks", []):
		out.append({"kind": "landmark", "id": l.id, "name": l.name, "screen": Vector2(l.screen[0], l.screen[1]), "at": Vector2(l.world[0], l.world[1])})
	for d: Dictionary in view.get("districts", []):
		out.append({"kind": "district", "id": d.code, "screen": Vector2(d.screen[0], d.screen[1] - 6.0 * k), "at": Vector2(d.world[0], d.world[1])})
	return out


## Selects the pin under a screen point (true), or closes the card (false: the click is the map's).
func click(at: Vector2, view: Dictionary, k: float, from: Vector2) -> bool:
	if entry_at != Vector2.INF:
		cancel_entry()
	var p := Marks.pick(at, pins(view, k), Marks.HIT_PX * k)
	if p.is_empty():
		close()
		return false
	select(p, from)
	return true


func select(pin: Dictionary, from: Vector2) -> void:
	selected = pin
	card = Marks.card_of(pin, cards)
	card["distM"] = snappedf(from.distance_to(pin.at as Vector2), 0.1)
	note = ""
	_show()


func close() -> void:
	selected = {}
	card = {}
	entry_at = Vector2.INF
	_give_keys()
	note = ""
	if panel != null:
		edit.release_focus()
		panel.visible = false


## Refreshes the distance (the player can be moved by a load) and the texts.
func _show() -> void:
	var on := not card.is_empty() or entry_at != Vector2.INF
	panel.visible = on
	if not on:
		return
	var naming := entry_at != Vector2.INF
	edit.visible = naming
	_place.visible = naming
	_route.visible = not naming and not card.is_empty()
	_remove.visible = not naming and str(card.get("kind", "")) == "custom"
	if naming:
		_hi.text = ""
		_en.text = Words.word("marker_new")
		_what.text = Words.word("marker_name_hint")
		_sub.text = ""
		_dist.text = ""
	else:
		_hi.text = str(card.name_hi)
		_en.text = str(card.name_en)
		_what.text = Words.word(str(card.what)) if str(card.what).begins_with("marker_") else str(card.what)
		_sub.text = Words.word(str(card.sub)) if str(card.sub) != "" else ""
		_dist.text = Words.word("card_distance") % Marks.fmt_m(float(card.distM))
	_hi.visible = _hi.text != ""
	_sub.visible = _sub.text != ""
	_dist.visible = _dist.text != ""
	_note.text = note
	_note.visible = note != ""
	panel.reset_size()


## Set route on the card: the GPS target at the pin (a mission marker for a giver, a waypoint for the rest).
func set_route() -> bool:
	if selected.is_empty():
		return false
	var g: Node = _s._gps()
	if g == null:
		return false
	var at: Vector2 = selected.at
	g.set_target(Vector3(at.x, _s._player_y(), at.y), "objective" if str(selected.kind) == "giver" else "waypoint")
	routes += 1
	note = Words.word("marker_route_set")
	_show()
	return true


func remove_selected() -> bool:
	if selected.is_empty() or str(selected.kind) != "custom":
		return false
	var ok := marks.remove(str(selected.id))
	_store(_s._save())
	close()
	return ok


## --- naming a marker -----------------------------------------------------------------------------------------------

## A right click at a world point: the name field (or the marker_full words when 5 are placed).
func begin_entry(world: Vector2) -> void:
	selected = {}
	card = {}
	if marks.is_full():
		refused += 1
		entry_at = Vector2.INF
		card = {"kind": "full", "id": "", "name_en": Words.word("marker_new"), "name_hi": "", "what": "", "sub": "", "distM": 0.0}
		note = Words.word("marker_full")
		_show()
		_route.visible = false
		_dist.visible = false
		return
	entry_at = world
	note = ""
	edit.text = ""
	_take_keys()
	_show()
	edit.grab_focus()


func cancel_entry() -> void:
	entry_at = Vector2.INF
	_give_keys()
	edit.release_focus()
	_show()


## Places the named marker at the entry point and selects it.
func place() -> Dictionary:
	if entry_at == Vector2.INF:
		return {"ok": false, "msg": "no_entry"}
	var r := marks.add(edit.text, entry_at)
	var at := entry_at
	entry_at = Vector2.INF
	_give_keys()
	edit.release_focus()
	if not bool(r.ok):
		refused += 1
		note = Words.word(str(r.msg))
		_show()
		return r
	placed += 1
	_store(_s._save())
	select({"kind": "custom", "id": r.id, "name": r.name, "at": at}, _s._player_plan())
	return r


func typing() -> bool:
	return entry_at != Vector2.INF


## While the name field is open the keyboard keys are taken off every game action (InputMap), so a typed letter fires
## no action (the Input singleton marks an action pressed before any node sees the key, so a release afterwards is too
## late); they are put back when the field closes. Escape cancels the field and goes no further.
func key_while_typing(e: InputEvent) -> bool:
	if not typing() or not (e is InputEventKey):
		return false
	var k := e as InputEventKey
	var code: int = k.physical_keycode if k.physical_keycode != 0 else k.keycode
	if code == KEY_ESCAPE and k.pressed:
		cancel_entry()
		return true
	return false


var _held_keys: Dictionary = {}


func _take_keys() -> void:
	if not _held_keys.is_empty():
		return
	for a: StringName in InputMap.get_actions():
		if str(a).begins_with("ui_"):
			continue
		var keys := InputMap.action_get_events(a).filter(func(x: InputEvent) -> bool: return x is InputEventKey)
		if keys.is_empty():
			continue
		_held_keys[a] = keys
		for x: InputEvent in keys:
			InputMap.action_erase_event(a, x)
		Input.action_release(a)


func _give_keys() -> void:
	for a: StringName in _held_keys:
		if InputMap.has_action(a):
			for x: InputEvent in _held_keys[a]:
				InputMap.action_add_event(a, x)
	_held_keys = {}


func info() -> Dictionary:
	var list := []
	for m: Dictionary in marks.list:
		list.append({"id": m.id, "name": m.name, "world": [snappedf((m.at as Vector2).x, 0.01), snappedf((m.at as Vector2).y, 0.01)]})
	var r := panel.get_global_rect() if panel != null else Rect2()
	var c := card.duplicate()
	if not c.is_empty():
		c["distText"] = _dist.text
		c["what"] = _what.text
	return {"card": c if panel != null and panel.visible else {}, "selected": {"kind": selected.kind, "id": selected.id} if not selected.is_empty() else {},
		"cardRect": [r.position.x, r.position.y, r.size.x, r.size.y] if panel != null and panel.visible else null,
		"routeRect": _rect(_route), "removeRect": _rect(_remove), "placeRect": _rect(_place),
		"typing": typing(), "entryText": edit.text if edit != null else "", "note": note, "marks": list, "max": Marks.MAX,
		"placed": placed, "refused": refused, "routes": routes, "errors": errors}


static func _rect(c: Control) -> Variant:
	if c == null or not c.is_visible_in_tree():
		return null
	var r := c.get_global_rect()
	return [snappedf(r.position.x, 0.1), snappedf(r.position.y, 0.1), snappedf(r.size.x, 0.1), snappedf(r.size.y, 0.1)]
