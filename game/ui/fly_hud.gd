## The fly mode screen parts (P2-183, game/camera/fly_mode.gd): the corner readout (place, height, speed, the keys)
## and the place list (M). In the HUD glass style of the FPS counter. In the group "hud", so the debug hook hud(false)
## hides it for clean shots. The list is pages of FlyPlaces.PAGE rows: number keys 1 to 9 and 0 pick a row of the page,
## Up and Down move the mark and Enter picks it, Left and Right turn the page, a click picks a row.
extends CanvasLayer

const FlyPlaces := preload("res://world/fly_places.gd")

signal picked(index: int)

const BG := Color(0.08, 0.09, 0.1, 0.72)
const INK := Color("#fbf7ea")
const DIM := Color(0.98, 0.97, 0.92, 0.62)
const MARK := Color(0.96, 0.66, 0.22, 0.92)
const KEYS := "F8 leave   WASD move   Q E down up   Shift fast   Ctrl slow   Arrows or trackpad look   T top view   M places"

var places: Array = []
var outside := 0
var page := 0
var selected := 0
var menu_open := false
var _k := 1.0
var _readout: PanelContainer
var _place: Label
var _line: Label
var _keys: Label
var _menu: PanelContainer
var _title: Label
var _rows: VBoxContainer
var _foot: Label
var _buttons: Array[Button] = []


func _ready() -> void:
	layer = 90
	add_to_group("hud")
	process_mode = Node.PROCESS_MODE_ALWAYS
	_readout = _panel()
	add_child(_readout)
	var box := VBoxContainer.new()
	box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_readout.add_child(box)
	_place = _label(box, INK)
	_line = _label(box, INK)
	_keys = _label(box, DIM)
	_keys.text = KEYS
	_menu = _panel()
	add_child(_menu)
	var mb := VBoxContainer.new()
	_menu.add_child(mb)
	_title = _label(mb, INK)
	_rows = VBoxContainer.new()
	mb.add_child(_rows)
	for i in FlyPlaces.PAGE:
		var b := Button.new()
		b.alignment = HORIZONTAL_ALIGNMENT_LEFT
		b.focus_mode = Control.FOCUS_NONE
		b.flat = true
		b.add_theme_color_override("font_color", INK)
		b.add_theme_color_override("font_hover_color", MARK)
		b.pressed.connect(_on_row.bind(i))
		_rows.add_child(b)
		_buttons.append(b)
	_foot = _label(mb, DIM)
	_foot.mouse_filter = Control.MOUSE_FILTER_IGNORE
	get_viewport().size_changed.connect(_layout)
	_menu.visible = false
	_layout()


func show_readout(on: bool) -> void:
	_readout.visible = on
	if not on:
		open_menu(false)


## The three lines of the readout. Pure, unit tested.
static func readout_text(place: String, height_m: float, speed_ms: float, top: bool, loading: String) -> Array:
	var first := ("Loading %s..." % loading) if loading != "" else (place if place != "" else "Fly mode")
	var h := "%d m up" % roundi(height_m) if not is_nan(height_m) else "-- m up"
	var line := "%s   %d m/s (%d km/h)%s" % [h, roundi(speed_ms), roundi(speed_ms * 3.6), "   TOP VIEW" if top else ""]
	return [first, line, KEYS]


func set_readout(place: String, height_m: float, speed_ms: float, top: bool, loading: String) -> void:
	var t := readout_text(place, height_m, speed_ms, top, loading)
	_place.text = t[0]
	_line.text = t[1]


func set_places(list: Array, outside_count: int) -> void:
	places = list
	outside = outside_count
	page = clampi(page, 0, FlyPlaces.pages(places.size()) - 1)
	selected = clampi(selected, 0, maxi(0, places.size() - 1))
	_fill()


func open_menu(on: bool) -> void:
	menu_open = on
	_menu.visible = on
	if on:
		page = selected / FlyPlaces.PAGE
		_fill()


func move_mark(step: int) -> void:
	if places.is_empty():
		return
	selected = wrapi(selected + step, 0, places.size())
	page = selected / FlyPlaces.PAGE
	_fill()


func turn_page(step: int) -> void:
	var n := FlyPlaces.pages(places.size())
	page = wrapi(page + step, 0, n)
	selected = clampi(page * FlyPlaces.PAGE, 0, maxi(0, places.size() - 1))
	_fill()


## The centre of a row of the current page on screen (for the debug click), or null.
func row_centre(row: int) -> Variant:
	if row < 0 or row >= _buttons.size() or not _buttons[row].visible:
		return null
	return _buttons[row].get_global_rect().get_center()


func _on_row(row: int) -> void:
	var i := page * FlyPlaces.PAGE + row
	if i < places.size():
		selected = i
		picked.emit(i)


func _fill() -> void:
	var n := FlyPlaces.pages(places.size())
	_title.text = "Fly to   (page %d of %d)" % [page + 1, n]
	for row in _buttons.size():
		var i := page * FlyPlaces.PAGE + row
		var b := _buttons[row]
		b.visible = i < places.size()
		if b.visible:
			b.text = "%d   %s" % [(row + 1) % 10, places[i].name]
			b.add_theme_color_override("font_color", MARK if i == selected else INK)
	var more := "" if outside == 0 else "   (%d places are outside this map)" % outside
	_foot.text = "1 to 9, 0 pick   Up Down and Enter   Left Right page   click   M or Esc close" + more


func _panel() -> PanelContainer:
	var p := PanelContainer.new()
	var st := StyleBoxFlat.new()
	st.bg_color = BG
	st.set_corner_radius_all(8)
	st.content_margin_left = 14
	st.content_margin_right = 14
	st.content_margin_top = 8
	st.content_margin_bottom = 8
	p.add_theme_stylebox_override("panel", st)
	p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return p


func _label(parent: Node, col: Color) -> Label:
	var l := Label.new()
	l.add_theme_color_override("font_color", col)
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	parent.add_child(l)
	return l


## Readout in the top right corner, the list in the middle of the screen.
func _layout() -> void:
	var size := get_viewport().get_visible_rect().size
	_k = maxf(0.6, size.y / 720.0)
	for l: Label in [_place, _line]:
		l.add_theme_font_size_override("font_size", int(15 * _k))
	_keys.add_theme_font_size_override("font_size", int(11 * _k))
	_title.add_theme_font_size_override("font_size", int(17 * _k))
	_foot.add_theme_font_size_override("font_size", int(11 * _k))
	for b in _buttons:
		b.add_theme_font_size_override("font_size", int(15 * _k))
	_readout.reset_size()
	_readout.position = Vector2(size.x - _readout.size.x - 24 * _k, 20 * _k)
	_menu.reset_size()
	_menu.custom_minimum_size = Vector2(520, 0) * _k
	_menu.reset_size()
	_menu.position = (size - _menu.size) * 0.5


func _process(_delta: float) -> void:
	# the readout's width follows its text: keep it in the corner
	if _readout.visible:
		var size := get_viewport().get_visible_rect().size
		_readout.reset_size()
		_readout.position = Vector2(size.x - _readout.size.x - 24 * _k, 20 * _k)
	if _menu.visible:
		var size2 := get_viewport().get_visible_rect().size
		_menu.reset_size()
		_menu.position = (size2 - _menu.size) * 0.5
