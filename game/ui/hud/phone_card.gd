## The phone text card (P2-1073, GAMEPLAY_TRACK.md GP-10 and section 5.1; HUD.md "Notifications"): top right under
## the money slot, one text at a time: an avatar disc with the sender's initial, the sender, the line and the reply key
## ("Y Reply"). P2-1117: the line is the Hinglish caption only (the line's "hinglish" field, its romanized field when it
## has none); no English row and no Devanagari. The autoload Givers (game/missions/givers.gd) owns the queue
## (givers_model.gd) and calls show_text each frame; this only draws.
## P2-1124 (owner direction 2026-12-10): the card keeps a card, frosted with the minimap's glass shader at the game hour,
## a dark glass day and night (the minimap's navy at night, a darker navy grey by day: reader 2026-12-11), a light edge;
## the words in the look kit (hud_style.gd): the sender once in the label capitals (closes R-084: a line's speaker
## "Chacha (message)" shows as CHACHA), the line in the caption face, the reply as the world prompt's ring and words.
## The avatar art is the requested asset ui_phone_avatar_chacha; the marigold disc with the initial stands in.
## P2-1099: the HUD group "notifications": top right under the reserved wanted and weapon slots (Hud.notif_top), shown
## and hidden through the HUD's motion module (Hud.motion), so a text slides in from the right edge and fades out. With
## no real text it shows the HUD's demo text (hud('demo', {text})).
extends CanvasLayer

const Words := preload("res://ui/hud/hud_words.gd")
const Prompt := preload("res://ui/hud/hud_prompt.gd")
const Subs := preload("res://ui/hud/subtitles.gd")
const Style := preload("res://ui/hud/hud_style.gd")
const Ring := preload("res://ui/hud/prompt_ring.gd")
const Minimap := preload("res://ui/hud/minimap.gd")
const GLASS := preload("res://ui/hud/minimap_glass.gdshader")

const AVATAR := Color(1.0, 0.7, 0.14)
const WIDTH := 440.0
## The card's top below the screen top (px at 1080p) when there is no Hud to ask.
const TOP := 170.0
const CORNER := 14.0
const BLUR_PX := 14.0
## The reply ring (px at 1080p).
const REPLY_RING := 24.0
## The card's glass by day (reader 2026-12-11: the minimap's light grey day tint made the card a milky slab with
## low-contrast text): a dark navy grey with the world showing through, so day and night are one dark glass style with
## white text; at night the minimap's navy (GLASS_NIGHT). The world behind is dimmed a little by day too.
const CARD_DAY := Color(0.15, 0.17, 0.22, 0.58)
const CARD_DAY_WORLD := 0.7

var _glass: ColorRect
var _panel: PanelContainer
var _edge: StyleBoxFlat
var _avatar: Label
var _from: Label
var _line: Label
var _reply_row: HBoxContainer
var _reply_ring: Control
var _reply_key: Label
var _reply: Label
var _key := ""
var _size := Vector2.ZERO
var _day := 1.0


func _ready() -> void:
	layer = 82
	process_mode = Node.PROCESS_MODE_ALWAYS
	add_to_group("hud")
	# the frosted glass behind the card (the minimap's shader: a screen read, so it is a sibling, not a clip parent)
	_glass = ColorRect.new()
	_glass.name = "PhoneGlass"
	_glass.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var gm := ShaderMaterial.new()
	gm.shader = GLASS
	_glass.material = gm
	add_child(_glass)
	_panel = PanelContainer.new()
	_panel.name = "PhoneCard"
	_panel.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_edge = StyleBoxFlat.new()
	_edge.bg_color = Color(0, 0, 0, 0)
	_edge.set_border_width_all(1)
	_edge.border_color = Minimap.EDGE_DAY
	_edge.set_corner_radius_all(int(CORNER))
	_edge.anti_aliasing = true
	_panel.add_theme_stylebox_override("panel", _edge)
	add_child(_panel)
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 12)
	_panel.add_child(row)
	_avatar = Label.new()
	_avatar.name = "Avatar"
	_avatar.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_avatar.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	var av := StyleBoxFlat.new()
	av.bg_color = AVATAR
	av.set_corner_radius_all(24)
	_avatar.add_theme_stylebox_override("normal", av)
	row.add_child(_avatar)
	var col := VBoxContainer.new()
	col.add_theme_constant_override("separation", 2)
	col.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(col)
	_from = _label(col, "From")
	_line = _label(col, "Line")
	_line.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	_reply_row = HBoxContainer.new()
	_reply_row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	col.add_child(_reply_row)
	_reply_ring = Ring.new()
	_reply_ring.name = "Ring"
	_reply_row.add_child(_reply_ring)
	_reply_key = _label(_reply_ring, "Key")
	_reply_key.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_reply_key.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	_reply = _label(_reply_row, "Reply")
	_reply.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	# the kit's styles from the start (_fill sets them again at the window's scale)
	Style.apply(_from, "label")
	Style.apply(_line, "readout")
	_reply_key.label_settings = Prompt.words_settings(1.0, REPLY_RING * Prompt.KEY_SHARE)
	_reply.label_settings = Prompt.words_settings(1.0, 17.0)
	_panel.visible = false
	_glass.visible = false


static func _label(parent: Control, n: String) -> Label:
	var l := Label.new()
	l.name = n
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	parent.add_child(l)
	return l


## The sender of a line's speaker, named once: a trailing "(message)" or any other bracketed note is dropped
## ("Chacha (message)" is "Chacha"). Pure.
static func sender_of(speaker: String) -> String:
	var s := speaker.strip_edges()
	var at := s.find("(")
	if at > 0:
		s = s.substr(0, at).strip_edges()
	return s


## The card's glass at a day amount (0 night, 1 day): the minimap's glass shader, frost and gradient; the minimap's night
## navy, and by day the darker CARD_DAY (one dark glass style day and night). Pure.
static func glass_of(day: float) -> Dictionary:
	return {"tint": Minimap.GLASS_NIGHT.lerp(CARD_DAY, day), "frost": lerpf(Minimap.FROST.x, Minimap.FROST.y, day),
		"worldGain": lerpf(Minimap.NIGHT_WORLD, CARD_DAY_WORLD, day), "gradient": lerpf(Minimap.GRADIENT.x, Minimap.GRADIENT.y, day),
		"edge": Minimap.EDGE_NIGHT.lerp(Minimap.EDGE_DAY, day)}


## Draws `line` (a line of game/data/lines: speaker, hinglish, romanized) or hides the card for {}. `hidden`: the HUD is
## hidden (pause, map, fly mode), so the card is too.
func show_text(line: Dictionary, hidden: bool) -> void:
	var hud := get_node_or_null("/root/Hud")
	var motion: RefCounted = hud.motion if hud != null and "motion" in hud else null
	if line.is_empty() and hud != null and hud.has_method("demo_line"):
		line = hud.demo_line()
	var want := not line.is_empty()
	if motion != null:
		motion.want("notifications", true, want)
	var screen := get_viewport().get_visible_rect().size
	var k := maxf(0.5, screen.y / 1080.0)
	if want:
		_fill(line, k)
		var sz := _panel.get_combined_minimum_size()
		_size = Vector2(maxf(sz.x, WIDTH * k), sz.y)
	var drawn: bool = motion.drawn("notifications") if motion != null else want
	_panel.visible = drawn and not hidden
	_glass.visible = _panel.visible
	if not _panel.visible:
		return
	_panel.size = _size
	var a: float = motion.alpha("notifications") if motion != null else 1.0
	_panel.modulate.a = a
	_glass.modulate.a = a
	var mx := screen.x * 0.03
	var top: float = float(hud.notif_top) if hud != null and "notif_top" in hud and float(hud.notif_top) > 0.0 else TOP * k
	var off: Vector2 = motion.offset("notifications") * k if motion != null else Vector2.ZERO
	_panel.position = Vector2(screen.x - mx - _size.x, top) + off
	_frost(k)


## The frosted glass at the game hour, under the card's rect.
func _frost(k: float) -> void:
	var dc := get_node_or_null("/root/DayClock")
	_day = Style.day_amount(float(dc.get("hour")) if dc != null else 15.0)
	var g := glass_of(_day)
	var t: Color = g.tint
	_glass.position = _panel.position
	_glass.size = _panel.size
	var gm := _glass.material as ShaderMaterial
	gm.set_shader_parameter("tint", Vector4(t.r, t.g, t.b, t.a))
	gm.set_shader_parameter("rect_px", _panel.size)
	gm.set_shader_parameter("corner_px", CORNER * k)
	gm.set_shader_parameter("blur_px", BLUR_PX * k)
	gm.set_shader_parameter("frost", float(g.frost))
	gm.set_shader_parameter("world_gain", float(g.worldGain))
	gm.set_shader_parameter("gradient", float(g.gradient))
	_edge.border_color = g.edge
	var cr := int(round(CORNER * k))
	if _edge.corner_radius_top_left != cr:
		_edge.set_corner_radius_all(cr)


func _fill(line: Dictionary, k: float) -> void:
	var r := Prompt.ring_of("phone_reply", false)
	var key := "%s|%s|%s" % [line.get("id", ""), k, r.key]
	if key == _key:
		return
	_key = key
	var who := sender_of(str(line.get("speaker", "")))
	_avatar.text = who.substr(0, 1).to_upper() if who != "" else "?"
	_avatar.custom_minimum_size = Vector2(48, 48) * k
	_avatar.size_flags_vertical = Control.SIZE_SHRINK_BEGIN
	Style.apply(_avatar, "label", k)
	_avatar.label_settings.font_size = int(24 * k)
	_avatar.label_settings.font_color = Color(0.1, 0.1, 0.1)
	# dark ink on its own marigold disc: no edge layers at all (P2-1188: clear layers still cost draw calls)
	_avatar.label_settings.stacked_shadow_count = 0
	_avatar.label_settings.stacked_outline_count = 0
	Style.apply(_from, "label", k)
	_from.text = who
	Style.apply(_line, "readout", k)
	_line.text = str(Subs.caption_of(line).text)
	var d: float = round(REPLY_RING * k)
	_reply_row.add_theme_constant_override("separation", int(round(8 * k)))
	_reply_ring.set("ring", str(r.ring))
	_reply_ring.custom_minimum_size = Vector2(d, d)
	_reply_ring.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	_reply_key.label_settings = Prompt.words_settings(k, REPLY_RING * Prompt.KEY_SHARE)
	_reply_key.text = str(r.key)
	_reply_key.position = Vector2.ZERO
	_reply_key.size = Vector2(d, d)
	_reply.label_settings = Prompt.words_settings(k, 17.0)
	_reply.uppercase = true
	_reply.text = Words.word("phone_reply")
	_from.custom_minimum_size.x = (WIDTH - 90.0) * k
	_edge.content_margin_left = 14 * k
	_edge.content_margin_right = 14 * k
	_edge.content_margin_top = 10 * k
	_edge.content_margin_bottom = 10 * k
	_panel.size = Vector2.ZERO


## The card's screen rect while it is drawn, else an empty rect (the HUD stacks the money under it).
func rect() -> Rect2:
	return _panel.get_global_rect() if _panel != null and _panel.is_visible_in_tree() else Rect2()


## The look read (hud('info').look.groups.phone): the card (1, frosted), its labels, the header row.
func look() -> Dictionary:
	return {"panels": 1, "frosted": _glass.material is ShaderMaterial, "labels": [_from, _line, _reply_key, _reply],
		"header": _from.text}


## {visible, text, line, rows, rect} as the HUD's elements report: text is "<from> | <line>", line the line row alone,
## rows the text rows drawn (from, line, reply), reply "<key> <word>".
func info() -> Dictionary:
	var r := _panel.get_global_rect()
	var on := _panel.is_visible_in_tree()
	var reply := "%s %s" % [_reply_key.text, _reply.text]
	return {"visible": on, "text": "%s | %s" % [_from.text, _line.text] if on else "", "line": _line.text if on else "",
		"rows": [_from.text, _line.text, reply] if on else [], "reply": reply if on else "", "header": _from.text if on else "",
		"rect": [snappedf(r.position.x, 0.1), snappedf(r.position.y, 0.1), snappedf(r.size.x, 0.1), snappedf(r.size.y, 0.1)],
		"fontPx": (_line.label_settings.font_size if _line.label_settings != null else 0) if on else 0,
		"day": snappedf(_day, 0.01)}
