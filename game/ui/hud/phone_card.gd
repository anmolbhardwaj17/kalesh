## The phone text card (P2-1073, GAMEPLAY_TRACK.md GP-10 and section 5.1; HUD.md "Notifications"): top right under
## the money slot, one text at a time: an avatar disc with the sender's initial, the sender, the Hinglish line, the
## English row and the reply key ("Y Reply"). Grey on purpose (the look pass is refine work). The autoload Givers
## (game/missions/givers.gd) owns the queue (givers_model.gd) and calls show_text each frame; this only draws.
## The avatar art is the requested asset ui_phone_avatar_chacha; the marigold disc with the initial stands in.
extends CanvasLayer

const Words := preload("res://ui/hud/hud_words.gd")
const Prompt := preload("res://ui/hud/hud_prompt.gd")

const BG := Color(0.1, 0.11, 0.12, 0.9)
const INK := Color(0.95, 0.95, 0.92)
const DIM := Color(0.78, 0.78, 0.75)
const AVATAR := Color(1.0, 0.7, 0.14)
const WIDTH := 440.0
## The card's top below the screen top (px at 1080p): under the money slot of the driving layout.
const TOP := 128.0
const MARGIN_X := 64.0

var _panel: PanelContainer
var _avatar: Label
var _from: Label
var _line: Label
var _en: Label
var _reply: Label
var _key := ""


func _ready() -> void:
	layer = 82
	process_mode = Node.PROCESS_MODE_ALWAYS
	add_to_group("hud")
	_panel = PanelContainer.new()
	_panel.name = "PhoneCard"
	_panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var st := StyleBoxFlat.new()
	st.bg_color = BG
	st.set_corner_radius_all(8)
	_panel.add_theme_stylebox_override("panel", st)
	add_child(_panel)
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 12)
	_panel.add_child(row)
	_avatar = Label.new()
	_avatar.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_avatar.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	_avatar.add_theme_color_override("font_color", Color(0.1, 0.1, 0.1))
	var av := StyleBoxFlat.new()
	av.bg_color = AVATAR
	av.set_corner_radius_all(24)
	_avatar.add_theme_stylebox_override("normal", av)
	row.add_child(_avatar)
	var col := VBoxContainer.new()
	col.add_theme_constant_override("separation", 2)
	col.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(col)
	_from = _label(col, DIM)
	_line = _label(col, INK)
	_en = _label(col, DIM)
	_reply = _label(col, AVATAR)
	_panel.visible = false


static func _label(parent: Control, colour: Color) -> Label:
	var l := Label.new()
	l.add_theme_color_override("font_color", colour)
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	parent.add_child(l)
	return l


## Draws `line` (a line of game/data/lines: speaker, romanized, en) or hides the card for {}. `hidden`: the HUD is
## hidden (pause, map, fly mode), so the card is too.
func show_text(line: Dictionary, hidden: bool) -> void:
	var on := not line.is_empty() and not hidden
	_panel.visible = on
	if not on:
		return
	var screen := get_viewport().get_visible_rect().size
	var k := maxf(0.5, screen.y / 1080.0)
	var key := "%s|%s" % [line.get("id", ""), k]
	if key != _key:
		_key = key
		var who := str(line.get("speaker", ""))
		_avatar.text = who.substr(0, 1).to_upper() if who != "" else "?"
		_avatar.custom_minimum_size = Vector2(48, 48) * k
		_avatar.size_flags_vertical = Control.SIZE_SHRINK_BEGIN
		_avatar.add_theme_font_size_override("font_size", int(24 * k))
		_from.text = "%s  .  %s" % [Words.word("phone_new_text"), who]
		_line.text = str(line.get("romanized", ""))
		_en.text = str(line.get("en", ""))
		_reply.text = "%s %s" % [Prompt.glyph("phone_reply"), Words.word("phone_reply")]
		for p: Array in [[_from, 16], [_line, 21], [_en, 17], [_reply, 17]]:
			(p[0] as Label).add_theme_font_size_override("font_size", int(float(p[1]) * k))
		_from.custom_minimum_size.x = (WIDTH - 90.0) * k
		var st := _panel.get_theme_stylebox("panel") as StyleBoxFlat
		st.content_margin_left = 14 * k
		st.content_margin_right = 14 * k
		st.content_margin_top = 10 * k
		st.content_margin_bottom = 10 * k
		_panel.size = Vector2.ZERO
	var sz := _panel.get_combined_minimum_size()
	_panel.size = Vector2(maxf(sz.x, WIDTH * k), sz.y)
	_panel.position = Vector2(screen.x - MARGIN_X * k - _panel.size.x, TOP * k)


## {visible, text, rect} as the HUD's elements report.
func info() -> Dictionary:
	var r := _panel.get_global_rect()
	var on := _panel.is_visible_in_tree()
	return {"visible": on, "text": "%s | %s | %s" % [_from.text, _line.text, _en.text] if on else "", "reply": _reply.text if on else "",
		"rect": [snappedf(r.position.x, 0.1), snappedf(r.position.y, 0.1), snappedf(r.size.x, 0.1), snappedf(r.size.y, 0.1)],
		"fontPx": int(_line.get_theme_font_size("font_size")) if on else 0}
