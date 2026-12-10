## The HUD look kit sheet (P2-1116): every text style and icon of game/ui/hud/hud_style.gd laid out where the final HUD
## will hold them, over the live street, for the side by side with the owner's reference images
## (harness/bin/hudsheet.mjs). Debug only: made and removed by the hook hud('style', {sheet}) in mission_routes.gd; not
## in the group hud, so hud(false) hides the grey HUD and leaves the sheet. The frosted panel takes its tint from the
## game hour (DayClock) every frame. Sizes are 1080p values scaled by the window height.
extends CanvasLayer

const Style := preload("res://ui/hud/hud_style.gd")
const Words := preload("res://ui/hud/hud_words.gd")
## Margins of the HUD frame at 1080p (STYLE_BIBLE "UI": 64 px sides, 56 px top and bottom).
const MX := 64.0
const MY := 56.0

var _root: Control
var _panel: Panel
var _panel_box: StyleBoxFlat
var _labels := {}
var _k := 1.0


func _ready() -> void:
	layer = 60
	process_mode = Node.PROCESS_MODE_ALWAYS
	_root = Control.new()
	_root.set_anchors_preset(Control.PRESET_FULL_RECT)
	_root.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_root)
	_build()
	get_viewport().size_changed.connect(_rebuild)


func _rebuild() -> void:
	for c in _root.get_children():
		c.queue_free()
	_labels.clear()
	_build()


func _process(_delta: float) -> void:
	if _panel_box != null:
		_panel_box.bg_color = Style.tint(_hour())


func _hour() -> float:
	var day := get_node_or_null("/root/DayClock")
	return float(day.hour) if day != null else 15.0


func _build() -> void:
	var vs := get_viewport().get_visible_rect().size
	_k = vs.y / 1080.0
	var k := _k
	var right := vs.x - MX * k
	# ---- top right: wanted stars (dim first, as the level fills from the right), knowledge chips, ammo, weapon
	var star := 44.0 * k
	var gap := 6.0 * k
	for i in 5:
		_icon("star_dim" if i < 2 else "star_filled", Vector2(right - (5 - i) * (star + gap) + gap, MY * k), Vector2(star, star))
	var chip := 38.0 * k
	var chips := ["chip_witnesses", "chip_clothes", "chip_face", "chip_vehicle"]
	for i in chips.size():
		_icon(chips[i], Vector2(right - (4 - i) * (chip + 12.0 * k) + 12.0 * k, (MY + 56.0) * k), Vector2(chip, chip))
	var ammo := _text("numerals", "12", Vector2.ZERO)
	var reserve := _text("numerals_dim", "48", Vector2.ZERO)
	var aw := reserve.get_minimum_size().x
	reserve.position = Vector2(right - aw, (MY + 102.0) * k)
	ammo.position = Vector2(reserve.position.x - 18.0 * k - ammo.get_minimum_size().x, reserve.position.y)
	_labels["ammo"] = ammo
	_labels["reserve"] = reserve
	_icon("weapon_pistol", Vector2(right - 128.0 * k, (MY + 166.0) * k), Vector2(128.0 * k, 64.0 * k))
	_icon("weapon_lathi", Vector2(right - 192.0 * k, (MY + 236.0) * k), Vector2(192.0 * k, 96.0 * k))
	# ---- world prompts: a key ring with its key letter, a pad ring, then the action in condensed capitals
	# the ui.csv verb plus who words the world prompt task will use (English UI, Hinglish captions only)
	_prompt("key_ring", "F", Words.word("prompt_get_in") % Words.word("thing_auto"), Vector2(vs.x * 0.58, vs.y * 0.52))
	_prompt("pad_south", "", Words.word("prompt_talk_to") % Words.word("who_elder"), Vector2(vs.x * 0.58, vs.y * 0.52 + 44.0 * k))
	# ---- caption bottom centre, Hinglish, no panel
	var cap := _text("caption", "Bhaiya, Connaught Place chaloge? Meter se chalna, haan.", Vector2.ZERO)
	var cs := cap.get_minimum_size()
	cap.position = Vector2((vs.x - cs.x) * 0.5, vs.y - MY * k - 70.0 * k - cs.y)
	_labels["caption"] = cap
	# ---- bottom left: the frosted minimap panel, heading up, route, dots, arrow disc, north disc, distance readout
	var pw := 330.0 * k
	var ph := 196.0 * k
	var pp := Vector2(MX * k, vs.y - MY * k - ph)
	_panel = Panel.new()
	_panel_box = StyleBoxFlat.new()
	_panel_box.bg_color = Style.tint(_hour())
	_panel_box.set_corner_radius_all(int(18.0 * k))
	_panel_box.border_color = Color(1, 1, 1, 0.22)
	_panel_box.set_border_width_all(maxi(1, int(round(1.5 * k))))
	_panel.add_theme_stylebox_override("panel", _panel_box)
	_panel.position = pp
	_panel.size = Vector2(pw, ph)
	_panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_root.add_child(_panel)
	var route := Line2D.new()
	var arrow_c := Vector2(pw * 0.5, ph - 34.0 * k)
	var goal := Vector2(pw * 0.36, 0.0)
	for i in 13:
		var s := i / 12.0
		route.add_point(arrow_c.lerp(goal, s) + Vector2(sin(s * PI) * 34.0 * k, 0.0))
	route.width = 9.0 * k
	route.begin_cap_mode = Line2D.LINE_CAP_ROUND
	route.end_cap_mode = Line2D.LINE_CAP_ROUND
	var grad := Gradient.new()
	grad.set_color(0, Color(Style.OBJECTIVE, 0.0))
	grad.set_color(1, Color(Style.OBJECTIVE, 0.95))
	grad.add_point(0.35, Color(Style.OBJECTIVE, 0.85))
	route.gradient = grad
	_panel.add_child(route)
	for wp: Vector2 in [Vector2(0.64, 0.34), Vector2(0.71, 0.55), Vector2(0.27, 0.62)]:
		_icon("waypoint_dot", pp + Vector2(pw * wp.x, ph * wp.y) - Vector2(11, 11) * k, Vector2(22, 22) * k)
	_icon("objective_dot", pp + goal - Vector2(15, 15) * k, Vector2(30, 30) * k)
	_icon("player_arrow", pp + arrow_c - Vector2(22, 22) * k, Vector2(44, 44) * k)
	_icon("north_disc", pp + Vector2(-13.0 * k, ph * 0.72 - 13.0 * k), Vector2(26, 26) * k)
	var dist := _text("readout", "1.6 km", pp + Vector2(16.0, 12.0) * k)
	_labels["readout"] = dist
	# a label sits outside any panel: the street name over the minimap
	var lab := _text("label", "Janpath", pp + Vector2(0.0, -34.0 * k))
	_labels["label"] = lab


func _icon(id: String, at: Vector2, size: Vector2) -> TextureRect:
	var r := TextureRect.new()
	r.texture = Style.icon(id)
	r.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	r.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	r.texture_filter = CanvasItem.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS
	r.position = at
	r.size = size
	r.mouse_filter = Control.MOUSE_FILTER_IGNORE
	r.set_meta("icon", id)
	_root.add_child(r)
	return r


func _text(style: String, s: String, at: Vector2) -> Label:
	var l := Label.new()
	l.text = s
	Style.apply(l, style, _k)
	l.position = at
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	l.set_meta("style", style)
	_root.add_child(l)
	l.size = l.get_minimum_size()
	return l


## A world prompt: the ring glyph (a key letter in it for a keyboard key), then the action, vertically centred.
func _prompt(ring: String, key: String, verb: String, at: Vector2) -> void:
	var d := 30.0 * _k
	_icon(ring, at, Vector2(d, d))
	if key != "":
		var kl := _text("prompt", key, Vector2.ZERO)
		var ks := kl.get_minimum_size()
		kl.position = at + (Vector2(d, d) - ks) * 0.5
		_labels["key_" + key] = kl
	var vl := _text("prompt", verb, Vector2.ZERO)
	vl.position = at + Vector2(d + 8.0 * _k, (d - vl.get_minimum_size().y) * 0.5)
	_labels["prompt_" + ring] = vl


## What the sheet shows, for hud('style'): every text with its style, px and rect, every icon rect, the panel tint.
func info() -> Dictionary:
	var texts := []
	var icons := []
	for c in _root.get_children():
		if c is Label:
			var l := c as Label
			var r := l.get_global_rect()
			texts.append({"style": l.get_meta("style", ""), "text": l.text, "upper": l.uppercase,
				"px": l.label_settings.font_size if l.label_settings != null else 0, "rect": [r.position.x, r.position.y, r.size.x, r.size.y],
				"panel": l.has_theme_stylebox_override("normal")})
		elif c is TextureRect:
			var t := c as TextureRect
			var r2 := t.get_global_rect()
			icons.append({"id": str(t.get_meta("icon", "")), "drawn": t.texture != null, "rect": [r2.position.x, r2.position.y, r2.size.x, r2.size.y]})
	var pr := _panel.get_global_rect() if _panel != null else Rect2()
	var c := _panel_box.bg_color if _panel_box != null else Color()
	return {"on": true, "texts": texts, "icons": icons, "panel": {"rect": [pr.position.x, pr.position.y, pr.size.x, pr.size.y],
		"rgba": [c.r, c.g, c.b, c.a], "luminance": Style.luminance(c)}}
