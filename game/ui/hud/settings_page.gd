## The HUD page of the pause menu (P2-1148; HUD.md "Settings", the HUD reference doc section 6): one row per HUD group
## with Off, Dynamic and On, the navigation preset (route line and chevrons, route line only, chevrons only), the
## subtitle size in three steps and reduced motion. The choices live in Hud.settings (hud_settings.gd) and every change
## goes through Hud.set_setting(), which applies it at once and writes the profile's settings file. In the grey look of
## the pause menu (its final look is refine work). pause_menu.gd adds it to its panel and hands it the keys while it
## is open: Up and Down pick a row, Left and Right step its choice; a click on a choice picks it. info() is
## state().pause.hudPage.
extends VBoxContainer

const Words := preload("res://ui/hud/hud_words.gd")
const Settings := preload("res://ui/hud/hud_settings.gd")

const INK := Color("#fbf7ea")
const DIM := Color(0.98, 0.97, 0.92, 0.66)
const MARK := Color(0.96, 0.66, 0.22, 1.0)
const DARK := Color(0.1, 0.08, 0.05)

## The row picked with Up and Down.
var sel := 0
## Changes made from this page since boot.
var picks := 0
var _title: Label
var _grid: GridContainer
var _foot: Label
## [{id, label, buttons: [Button], choices: [value]}] in page order.
var _rows: Array[Dictionary] = []
var _k := 1.0


func _init() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_theme_constant_override("separation", 8)
	_title = _label(self, INK, Words.word("hud_set_title"))
	_grid = GridContainer.new()
	_grid.columns = 4
	_grid.add_theme_constant_override("h_separation", 6)
	_grid.add_theme_constant_override("v_separation", 4)
	_grid.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_grid)
	for r: Dictionary in Settings.new().rows():
		var row := {"id": str(r.id), "label": _label(_grid, INK, Words.word(str(r.word))), "buttons": [], "choices": r.choices}
		for i in 3:
			if i < (r.choices as Array).size():
				var v := str(r.choices[i])
				var b := Button.new()
				b.focus_mode = Control.FOCUS_NONE
				b.text = Words.word(str(Settings.WORDS.get(v, v)))
				b.pressed.connect(_click.bind(str(r.id), v))
				_grid.add_child(b)
				(row.buttons as Array).append(b)
			else:
				var gap := Control.new()
				gap.mouse_filter = Control.MOUSE_FILTER_IGNORE
				_grid.add_child(gap)
		_rows.append(row)
	_foot = _label(self, DIM, Words.word("hud_set_keys"))
	visible = false


## The Hud the page changes: `hud` when set (tests), else the autoload.
var hud: Node = null


func _hud() -> Node:
	return hud if hud != null else get_node_or_null("/root/Hud")


func _click(id: String, value: String) -> void:
	var at := _rows.map(func(r: Dictionary) -> String: return str(r.id)).find(id)
	if at >= 0:
		sel = at
	_choose(id, value)


func _choose(id: String, value: String) -> void:
	var hud := _hud()
	if hud != null and hud.set_setting(id, value):
		picks += 1
	refresh()


## A key while the page is open: Up and Down pick a row, Left and Right step its choice. True when used.
func key(k: int) -> bool:
	match k:
		KEY_UP, KEY_DOWN:
			sel = clampi(sel + (-1 if k == KEY_UP else 1), 0, _rows.size() - 1)
			refresh()
			return true
		KEY_LEFT, KEY_RIGHT:
			var r: Dictionary = _rows[sel]
			var c: Array = r.choices
			var cur := _value_of(str(r.id))
			var at := clampi(c.find(cur) + (-1 if k == KEY_LEFT else 1), 0, c.size() - 1)
			if str(c[at]) != cur:
				_choose(str(r.id), str(c[at]))
			return true
	return false


func _value_of(id: String) -> String:
	var hud := _hud()
	if hud == null:
		return ""
	for r: Dictionary in hud.settings.rows():
		if str(r.id) == id:
			return str(r.value)
	return ""


## Marks each row's current choice (marigold) and the picked row's name.
func refresh() -> void:
	for i in _rows.size():
		var r: Dictionary = _rows[i]
		var cur := _value_of(str(r.id))
		(r.label as Label).add_theme_color_override("font_color", MARK if i == sel else INK)
		(r.label as Label).text = ("> " if i == sel else "   ") + Words.word(str(_word_of(str(r.id))))
		for j in (r.buttons as Array).size():
			var b: Button = r.buttons[j]
			var on := str(r.choices[j]) == cur
			b.add_theme_color_override("font_color", DARK if on else INK)
			b.add_theme_color_override("font_hover_color", DARK if on else MARK)
			var st := StyleBoxFlat.new()
			st.bg_color = MARK if on else Color(1, 1, 1, 0.08)
			st.set_corner_radius_all(6)
			st.content_margin_left = 10
			st.content_margin_right = 10
			st.content_margin_top = 2
			st.content_margin_bottom = 2
			for s in ["normal", "hover", "pressed"]:
				b.add_theme_stylebox_override(s, st)


static func _word_of(id: String) -> String:
	for r: Dictionary in Settings.new().rows():
		if str(r.id) == id:
			return str(r.word)
	return id


func set_scale_k(k: float) -> void:
	_k = k
	_title.add_theme_font_size_override("font_size", int(20 * k))
	_foot.add_theme_font_size_override("font_size", int(11 * k))
	for r: Dictionary in _rows:
		(r.label as Label).add_theme_font_size_override("font_size", int(14 * k))
		(r.label as Label).custom_minimum_size = Vector2(190 * k, 0)
		for b: Button in r.buttons:
			b.add_theme_font_size_override("font_size", int(13 * k))


## {shown, sel, picks, rows: [{id, value, rect, choices: [{value, rect}]}]} (rects [x, y, w, h] on screen).
func info() -> Dictionary:
	var rows := []
	for i in _rows.size():
		var r: Dictionary = _rows[i]
		var ch := []
		for j in (r.buttons as Array).size():
			ch.append({"value": str(r.choices[j]), "rect": _rect_of(r.buttons[j]) if visible else null})
		rows.append({"id": r.id, "value": _value_of(str(r.id)), "rect": _rect_of(r.label) if visible else null, "choices": ch})
	return {"shown": is_visible_in_tree(), "sel": sel, "selId": str(_rows[sel].id), "picks": picks, "rows": rows}


static func _rect_of(c: Control) -> Array:
	var r := c.get_global_rect()
	return [snappedf(r.position.x, 0.1), snappedf(r.position.y, 0.1), snappedf(r.size.x, 0.1), snappedf(r.size.y, 0.1)]


func _label(parent: Node, col: Color, text: String) -> Label:
	var l := Label.new()
	l.add_theme_color_override("font_color", col)
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	l.text = text
	parent.add_child(l)
	return l
